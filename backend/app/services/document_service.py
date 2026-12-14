from datetime import datetime, timezone
from pathlib import Path
from typing import List, Optional
from uuid import uuid4

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.api.deps import get_owned_ready_documents
from app.api.routers.settings import get_or_create_user_settings
from app.core.config import get_settings
from app.core.logging_config import get_logger
from app.db.models import Document, DocumentProcessingJob, User
from app.schemas.document import DocumentSearchResult
from app.services.chunker import chunk_extracted_pages
from app.services.embeddings import EmbeddingService
from app.services.pdf_processor import (
    PdfProcessingError,
    extract_pdf_pages,
    sanitize_filename,
    validate_pdf_upload,
)
from app.services.vector_store import ChromaVectorStore

logger = get_logger(__name__)


def ingest_pdf_upload(
    *,
    user: User,
    filename: str,
    content_type: Optional[str],
    data: bytes,
    db: Session,
) -> Document:
    """Validate, store, extract, chunk, embed, and index an uploaded PDF document."""
    settings = get_settings()
    user_settings = get_or_create_user_settings(user, db)

    safe_name, sha256_hash = validate_pdf_upload(
        filename=filename,
        content_type=content_type,
        data=data,
        max_size_bytes=settings.max_upload_size_bytes,
    )

    doc_id = str(uuid4())
    user_dir = Path(settings.UPLOAD_DIR) / user.id
    user_dir.mkdir(parents=True, exist_ok=True)
    storage_path = user_dir / f"{doc_id}.pdf"
    storage_path.write_bytes(data)

    doc = Document(
        id=doc_id,
        user_id=user.id,
        filename=safe_name,
        original_filename=safe_name,
        storage_path=str(storage_path),
        file_size_bytes=len(data),
        sha256_hash=sha256_hash,
        status="processing",
    )
    job = DocumentProcessingJob(
        document_id=doc_id,
        user_id=user.id,
        status="processing",
        stage="extracting",
        progress_pct=15,
    )
    db.add(doc)
    db.add(job)
    db.commit()

    try:
        extracted = extract_pdf_pages(
            file_path=storage_path,
            ocr_enabled=user_settings.ocr_enabled,
            ocr_min_chars=settings.OCR_MIN_CHARS_PER_PAGE,
            tesseract_cmd=settings.TESSERACT_CMD,
        )
        doc.page_count = extracted.page_count
        doc.pdf_metadata_json = extracted.metadata
        job.ocr_pages_count = extracted.ocr_pages_count
        job.stage = "chunking"
        job.progress_pct = 45
        db.commit()

        chunks = chunk_extracted_pages(
            user_id=user.id,
            document_id=doc.id,
            document_name=doc.filename,
            pages=extracted.pages,
            chunk_size=user_settings.chunk_size,
            chunk_overlap=user_settings.chunk_overlap,
        )

        if not chunks:
            raise PdfProcessingError("Document chunking produced zero non-empty chunks.")

        job.stage = "embedding"
        job.progress_pct = 75
        db.commit()

        embedder = EmbeddingService()
        vectors = embedder.embed_texts([c.text for c in chunks])

        job.stage = "indexing"
        job.progress_pct = 90
        db.commit()

        vector_store = ChromaVectorStore()
        created_count = vector_store.upsert_chunks(user.id, chunks, vectors)

        doc.status = "ready"
        doc.error_message = None
        job.status = "ready"
        job.stage = "completed"
        job.progress_pct = 100
        job.chunks_created = created_count
        job.completed_at = datetime.now(timezone.utc)
        db.commit()
    except PdfProcessingError as exc:
        logger.warning("PDF processing failed for document %s: %s", doc.id, str(exc))
        doc.status = "failed"
        doc.error_message = str(exc)
        job.status = "failed"
        job.error_detail = str(exc)
        job.completed_at = datetime.now(timezone.utc)
        db.commit()
    except Exception as exc:
        logger.exception("Unexpected ingestion failure for document %s: %s", doc.id, type(exc).__name__)
        doc.status = "failed"
        doc.error_message = f"Unexpected processing failure ({type(exc).__name__})."
        job.status = "failed"
        job.error_detail = doc.error_message
        job.completed_at = datetime.now(timezone.utc)
        db.commit()

    return db.scalar(
        select(Document)
        .where(Document.id == doc.id)
        .options(selectinload(Document.processing_jobs))
    ) or doc


def list_user_documents(
    *,
    user: User,
    db: Session,
    query: Optional[str] = None,
    status_filter: Optional[str] = None,
) -> List[Document]:
    stmt = (
        select(Document)
        .where(Document.user_id == user.id)
        .options(selectinload(Document.processing_jobs))
        .order_by(Document.created_at.desc())
    )
    if status_filter and status_filter != "all":
        stmt = stmt.where(Document.status == status_filter)
    docs = list(db.scalars(stmt).all())
    if query and query.strip():
        needle = query.strip().lower()
        docs = [d for d in docs if needle in d.filename.lower()]
    return docs


def rename_user_document(doc: Document, new_name: str, db: Session) -> Document:
    sanitized = sanitize_filename(new_name)
    doc.filename = sanitized
    db.add(doc)
    db.commit()
    db.refresh(doc)
    return doc


def delete_user_document(doc: Document, db: Session) -> None:
    try:
        ChromaVectorStore().delete_document(doc.user_id, doc.id)
    except Exception as exc:
        logger.warning("Chroma vector cleanup warning for %s: %s", doc.id, type(exc).__name__)

    file_path = Path(doc.storage_path)
    if file_path.exists():
        file_path.unlink(missing_ok=True)

    db.delete(doc)
    db.commit()


def semantic_search_documents(
    *,
    user: User,
    query: str,
    document_ids: Optional[List[str]],
    top_k: int,
    db: Session,
) -> List[DocumentSearchResult]:
    if document_ids:
        owned_docs = get_owned_ready_documents(document_ids, user, db)
    else:
        owned_docs = list(
            db.scalars(
                select(Document).where(Document.user_id == user.id, Document.status == "ready")
            ).all()
        )
    if not owned_docs:
        return []

    user_settings = get_or_create_user_settings(user, db)
    query_vec = EmbeddingService().embed_query(query)
    hits = ChromaVectorStore().query(
        user_id=user.id,
        query_embedding=query_vec,
        document_ids=[d.id for d in owned_docs],
        top_k=top_k,
        min_relevance_score=min(user_settings.min_relevance_score, 0.05),
    )
    name_map = {d.id: d.filename for d in owned_docs}
    return [
        DocumentSearchResult(
            document_id=h.document_id,
            document_name=name_map.get(h.document_id, h.document_name),
            page_number=h.page_number,
            chunk_index=h.chunk_index,
            excerpt=h.text,
            relevance_score=h.relevance_score,
        )
        for h in hits
    ]
