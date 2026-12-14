from datetime import datetime, timezone
from typing import Dict, List

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.api.deps import get_owned_ready_documents
from app.api.routers.settings import get_or_create_user_settings
from app.db.models import ChatCitation, Conversation, Feedback, Message, User
from app.schemas.chat import ChatRequest, ChatResponse, FeedbackRequest
from app.services.llm_provider import LLMProviderError, LLMProviderService
from app.services.rag_pipeline import retrieve_grounded_context
from app.services.serializers import (
    serialize_conversation_detail,
    serialize_conversation_summary,
    serialize_message,
)


def _user_feedback_map(user_id: str, message_ids: List[str], db: Session) -> Dict[str, str]:
    if not message_ids:
        return {}
    rows = db.scalars(
        select(Feedback).where(
            Feedback.user_id == user_id,
            Feedback.message_id.in_(message_ids),
        )
    ).all()
    return {row.message_id: row.rating for row in rows}


def _deduplicate_citations(chunks) -> list:
    """Keep top relevant unique (document_id, page_number, chunk_index) citations up to 6 items."""
    seen = set()
    unique = []
    for ch in chunks:
        key = (ch.document_id, ch.page_number, ch.chunk_index)
        if key in seen:
            continue
        seen.add(key)
        unique.append(ch)
        if len(unique) >= 6:
            break
    return unique


def handle_chat_turn(user: User, payload: ChatRequest, db: Session) -> ChatResponse:
    owned_docs = get_owned_ready_documents(payload.document_ids, user, db)
    doc_name_map = {d.id: d.filename for d in owned_docs}
    allowed_doc_ids = [d.id for d in owned_docs]

    user_settings = get_or_create_user_settings(user, db)
    top_k = payload.top_k or user_settings.top_k

    conversation: Conversation | None = None
    if payload.conversation_id:
        conversation = db.scalar(
            select(Conversation)
            .where(
                Conversation.id == payload.conversation_id,
                Conversation.user_id == user.id,
            )
            .options(selectinload(Conversation.messages).selectinload(Message.citations))
        )
        if not conversation:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Conversation not found.",
            )
        conversation.document_ids_json = allowed_doc_ids
    else:
        title = payload.message.strip().splitlines()[0][:80]
        conversation = Conversation(
            user_id=user.id,
            title=title or "New Document Chat",
            mode="qa",
            document_ids_json=allowed_doc_ids,
        )
        db.add(conversation)
        db.flush()

    target_regen_msg: Message | None = None
    if payload.regenerate_from_message_id:
        target_regen_msg = db.scalar(
            select(Message)
            .where(
                Message.id == payload.regenerate_from_message_id,
                Message.conversation_id == conversation.id,
                Message.role == "assistant",
            )
            .options(selectinload(Message.citations))
        )
        if not target_regen_msg:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Assistant message to regenerate was not found.",
            )

    existing_messages = list(conversation.messages) if conversation.messages else []
    history_pairs = [
        (m.role, m.content)
        for m in existing_messages
        if not target_regen_msg or m.id != target_regen_msg.id
    ]

    if target_regen_msg:
        # Locate preceding user message for clean response payload
        user_msg = next(
            (m for m in reversed(existing_messages) if m.role == "user" and m.created_at <= target_regen_msg.created_at),
            None,
        )
        if not user_msg:
            user_msg = Message(conversation_id=conversation.id, role="user", content=payload.message.strip())
            db.add(user_msg)
            db.flush()
    else:
        user_msg = Message(
            conversation_id=conversation.id,
            role="user",
            content=payload.message.strip(),
            is_grounded=True,
        )
        db.add(user_msg)
        db.flush()

    retrieval = retrieve_grounded_context(
        user_id=user.id,
        question=payload.message,
        document_ids=allowed_doc_ids,
        document_name_map=doc_name_map,
        top_k=top_k,
        min_relevance_score=user_settings.min_relevance_score,
        history=history_pairs,
    )

    llm_service = LLMProviderService()
    try:
        generated = llm_service.generate_chat_answer(
            question=payload.message,
            formatted_context=retrieval.formatted_context,
            chunks=retrieval.chunks,
            history=history_pairs,
            requested_provider=payload.llm_provider or user_settings.llm_provider,
            requested_model=user_settings.llm_model,
        )
    except LLMProviderError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=str(exc),
        ) from exc

    cited_chunks = _deduplicate_citations(retrieval.chunks) if generated.is_grounded else []

    if target_regen_msg:
        target_regen_msg.content = generated.answer
        target_regen_msg.provider_used = generated.provider_used
        target_regen_msg.model_used = generated.model_used
        target_regen_msg.is_grounded = generated.is_grounded
        target_regen_msg.suggested_questions_json = generated.suggested_questions
        target_regen_msg.citations.clear()
        db.flush()
        assistant_msg = target_regen_msg
    else:
        assistant_msg = Message(
            conversation_id=conversation.id,
            role="assistant",
            content=generated.answer,
            provider_used=generated.provider_used,
            model_used=generated.model_used,
            is_grounded=generated.is_grounded,
            suggested_questions_json=generated.suggested_questions,
        )
        db.add(assistant_msg)
        db.flush()

    for ch in cited_chunks:
        citation = ChatCitation(
            message_id=assistant_msg.id,
            document_id=ch.document_id,
            document_name=ch.document_name,
            page_number=ch.page_number,
            chunk_index=ch.chunk_index,
            excerpt=ch.text[:400],
            relevance_score=ch.relevance_score,
        )
        db.add(citation)

    conversation.updated_at = datetime.now(timezone.utc)
    db.add(conversation)
    db.commit()

    refreshed_user = db.scalar(
        select(Message).where(Message.id == user_msg.id).options(selectinload(Message.citations))
    ) or user_msg
    refreshed_assistant = db.scalar(
        select(Message).where(Message.id == assistant_msg.id).options(selectinload(Message.citations))
    ) or assistant_msg

    fb_map = _user_feedback_map(user.id, [refreshed_user.id, refreshed_assistant.id], db)
    return ChatResponse(
        conversation_id=conversation.id,
        user_message=serialize_message(refreshed_user, fb_map),
        assistant_message=serialize_message(refreshed_assistant, fb_map),
    )


def list_user_conversations(user: User, db: Session):
    convs = db.scalars(
        select(Conversation)
        .where(Conversation.user_id == user.id)
        .options(selectinload(Conversation.messages))
        .order_by(Conversation.updated_at.desc())
    ).all()
    return [serialize_conversation_summary(c) for c in convs]


def get_user_conversation_detail(conversation_id: str, user: User, db: Session):
    conv = db.scalar(
        select(Conversation)
        .where(Conversation.id == conversation_id, Conversation.user_id == user.id)
        .options(selectinload(Conversation.messages).selectinload(Message.citations))
    )
    if not conv:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found.")
    fb_map = _user_feedback_map(user.id, [m.id for m in conv.messages], db)
    return serialize_conversation_detail(conv, fb_map)


def delete_user_conversation(conversation_id: str, user: User, db: Session) -> None:
    conv = db.scalar(
        select(Conversation).where(Conversation.id == conversation_id, Conversation.user_id == user.id)
    )
    if not conv:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found.")
    db.delete(conv)
    db.commit()


def upsert_message_feedback(
    message_id: str,
    user: User,
    payload: FeedbackRequest,
    db: Session,
) -> None:
    msg = db.scalar(
        select(Message)
        .join(Conversation, Message.conversation_id == Conversation.id)
        .where(Message.id == message_id, Conversation.user_id == user.id)
    )
    if not msg:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Message not found.")

    existing = db.scalar(
        select(Feedback).where(Feedback.message_id == message_id, Feedback.user_id == user.id)
    )
    if existing:
        existing.rating = payload.rating
        existing.comment = payload.comment
        db.add(existing)
    else:
        db.add(
            Feedback(
                message_id=message_id,
                user_id=user.id,
                rating=payload.rating,
                comment=payload.comment,
            )
        )
    db.commit()
