from pathlib import Path
from typing import List, Optional

from fastapi import APIRouter, Depends, File, HTTPException, Query, Request, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.api.deps import get_current_user, get_owned_document
from app.core.config import get_settings
from app.core.rate_limit import limiter
from app.db.models import Document, User
from app.db.session import get_db
from app.schemas.auth import MessageResponse
from app.schemas.document import (
    DocumentRenameRequest,
    DocumentResponse,
    DocumentSearchResult,
)
from app.services.document_service import (
    delete_user_document,
    ingest_pdf_upload,
    list_user_documents,
    rename_user_document,
    semantic_search_documents,
)
from app.services.serializers import serialize_document

router = APIRouter(prefix="/documents", tags=["Documents"])
settings = get_settings()


@router.post("/upload", response_model=List[DocumentResponse], status_code=status.HTTP_201_CREATED)
@limiter.limit(settings.RATE_LIMIT_UPLOAD)
async def upload_documents(
    request: Request,
    files: List[UploadFile] = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> List[DocumentResponse]:
    """Upload one or more PDF files, extract text/metadata, chunk, embed, and index in ChromaDB."""
    if not files:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No files were provided in the upload request.",
        )

    results: List[DocumentResponse] = []
    for upload in files:
        data = await upload.read()
        doc = ingest_pdf_upload(
            user=current_user,
            filename=upload.filename or "document.pdf",
            content_type=upload.content_type,
            data=data,
            db=db,
        )
        results.append(serialize_document(doc))
    return results


@router.get("", response_model=List[DocumentResponse])
def get_documents(
    q: Optional[str] = Query(default=None),
    status_filter: Optional[str] = Query(default=None, alias="status"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> List[DocumentResponse]:
    """List documents owned by the authenticated user."""
    docs = list_user_documents(user=current_user, db=db, query=q, status_filter=status_filter)
    return [serialize_document(d) for d in docs]


@router.get("/search", response_model=List[DocumentSearchResult])
def search_documents(
    q: str = Query(..., min_length=1, max_length=500),
    document_ids: Optional[str] = Query(default=None),
    top_k: int = Query(default=8, ge=1, le=20),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> List[DocumentSearchResult]:
    """Run semantic vector search across the user's indexed PDF documents."""
    parsed_ids = [d.strip() for d in document_ids.split(",") if d.strip()] if document_ids else None
    return semantic_search_documents(
        user=current_user,
        query=q,
        document_ids=parsed_ids,
        top_k=top_k,
        db=db,
    )


@router.get("/{document_id}", response_model=DocumentResponse)
def get_document(
    document_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DocumentResponse:
    """Fetch metadata and latest processing job details for an owned document."""
    doc = get_owned_document(document_id, current_user, db)
    full_doc = db.scalar(
        select(Document)
        .where(Document.id == doc.id)
        .options(selectinload(Document.processing_jobs))
    )
    return serialize_document(full_doc or doc)


@router.patch("/{document_id}", response_model=DocumentResponse)
def rename_document(
    document_id: str,
    payload: DocumentRenameRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DocumentResponse:
    """Rename a user-owned document."""
    doc = get_owned_document(document_id, current_user, db)
    updated = rename_user_document(doc, payload.filename, db)
    return serialize_document(updated)


@router.get("/{document_id}/file")
def download_document_file(
    document_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Stream the raw PDF binary securely to the frontend PDF.js viewer."""
    doc = get_owned_document(document_id, current_user, db)
    path = Path(doc.storage_path)
    if not path.exists():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Stored PDF binary was not found on disk.",
        )
    return FileResponse(
        path=str(path),
        media_type="application/pdf",
        headers={"Content-Disposition": f'inline; filename="{doc.filename}"'},
    )


@router.delete("/{document_id}", response_model=MessageResponse)
def delete_document(
    document_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MessageResponse:
    """Delete an owned document from PostgreSQL, disk storage, and ChromaDB."""
    doc = get_owned_document(document_id, current_user, db)
    delete_user_document(doc, db)
    return MessageResponse(message="Document and associated embeddings deleted successfully.")
