from typing import Dict, Optional

from app.db.models import Conversation, Document, Message
from app.schemas.chat import (
    ChatMessageResponse,
    CitationResponse,
    ConversationDetailResponse,
    ConversationSummaryResponse,
)
from app.schemas.document import DocumentResponse, ProcessingJobResponse


def serialize_document(doc: Document) -> DocumentResponse:
    latest_job = doc.processing_jobs[0] if doc.processing_jobs else None
    return DocumentResponse(
        id=doc.id,
        filename=doc.filename,
        original_filename=doc.original_filename,
        file_size_bytes=doc.file_size_bytes,
        page_count=doc.page_count,
        status=doc.status,
        error_message=doc.error_message,
        pdf_metadata=doc.pdf_metadata_json or {},
        created_at=doc.created_at,
        updated_at=doc.updated_at,
        latest_job=ProcessingJobResponse.model_validate(latest_job) if latest_job else None,
    )


def serialize_message(
    msg: Message,
    user_feedback_map: Optional[Dict[str, str]] = None,
) -> ChatMessageResponse:
    rating = user_feedback_map.get(msg.id) if user_feedback_map else None
    return ChatMessageResponse(
        id=msg.id,
        conversation_id=msg.conversation_id,
        role=msg.role,  # type: ignore[arg-type]
        content=msg.content,
        provider_used=msg.provider_used,
        model_used=msg.model_used,
        is_grounded=msg.is_grounded,
        citations=[CitationResponse.model_validate(c) for c in msg.citations],
        suggested_questions=list(msg.suggested_questions_json or []),
        user_feedback=rating,  # type: ignore[arg-type]
        created_at=msg.created_at,
    )


def serialize_conversation_summary(conv: Conversation) -> ConversationSummaryResponse:
    return ConversationSummaryResponse(
        id=conv.id,
        title=conv.title,
        mode=conv.mode,  # type: ignore[arg-type]
        document_ids=list(conv.document_ids_json or []),
        message_count=len(conv.messages),
        created_at=conv.created_at,
        updated_at=conv.updated_at,
    )


def serialize_conversation_detail(
    conv: Conversation,
    user_feedback_map: Optional[Dict[str, str]] = None,
) -> ConversationDetailResponse:
    return ConversationDetailResponse(
        id=conv.id,
        title=conv.title,
        mode=conv.mode,  # type: ignore[arg-type]
        document_ids=list(conv.document_ids_json or []),
        messages=[serialize_message(m, user_feedback_map) for m in conv.messages],
        created_at=conv.created_at,
        updated_at=conv.updated_at,
    )
