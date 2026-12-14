from typing import List

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db.models import User
from app.db.session import get_db
from app.schemas.auth import MessageResponse
from app.schemas.chat import (
    ConversationDetailResponse,
    ConversationSummaryResponse,
    FeedbackRequest,
)
from app.services.chat_service import (
    delete_user_conversation,
    get_user_conversation_detail,
    list_user_conversations,
    upsert_message_feedback,
)

router = APIRouter(prefix="/conversations", tags=["Conversations"])


@router.get("", response_model=List[ConversationSummaryResponse])
def get_conversations(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> List[ConversationSummaryResponse]:
    """List all conversations belonging to the authenticated user."""
    return list_user_conversations(user=current_user, db=db)


@router.get("/{conversation_id}", response_model=ConversationDetailResponse)
def get_conversation(
    conversation_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ConversationDetailResponse:
    """Return full message thread and citations for an owned conversation."""
    return get_user_conversation_detail(conversation_id=conversation_id, user=current_user, db=db)


@router.delete("/{conversation_id}", response_model=MessageResponse)
def delete_conversation(
    conversation_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MessageResponse:
    """Delete an owned conversation and its messages/citations."""
    delete_user_conversation(conversation_id=conversation_id, user=current_user, db=db)
    return MessageResponse(message="Conversation deleted successfully.")


@router.post("/messages/{message_id}/feedback", response_model=MessageResponse)
def submit_feedback(
    message_id: str,
    payload: FeedbackRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MessageResponse:
    """Submit thumbs-up/down feedback on an assistant message."""
    upsert_message_feedback(message_id=message_id, user=current_user, payload=payload, db=db)
    return MessageResponse(message="Feedback recorded.")
