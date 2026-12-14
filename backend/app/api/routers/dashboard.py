from datetime import datetime, timedelta, timezone
from typing import Dict

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.api.deps import get_current_user
from app.db.models import Conversation, Document, Message, User
from app.db.session import get_db
from app.schemas.dashboard import DashboardStatsResponse
from app.schemas.settings import ActivityPoint
from app.services.serializers import serialize_conversation_summary, serialize_document

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


@router.get("/stats", response_model=DashboardStatsResponse)
def get_dashboard_stats(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DashboardStatsResponse:
    """Aggregate document, conversation, and 7-day activity metrics for the authenticated user."""
    docs = list(
        db.scalars(
            select(Document)
            .where(Document.user_id == current_user.id)
            .options(selectinload(Document.processing_jobs))
            .order_by(Document.created_at.desc())
        ).all()
    )

    convs = list(
        db.scalars(
            select(Conversation)
            .where(Conversation.user_id == current_user.id)
            .options(selectinload(Conversation.messages))
            .order_by(Conversation.updated_at.desc())
        ).all()
    )

    ready_count = sum(1 for d in docs if d.status == "ready")
    processing_count = sum(1 for d in docs if d.status in {"pending", "processing"})
    failed_count = sum(1 for d in docs if d.status == "failed")
    total_pages = sum(d.page_count for d in docs if d.status == "ready")
    total_messages = sum(len(c.messages) for c in convs)

    today = datetime.now(timezone.utc).date()
    day_keys = [(today - timedelta(days=offset)).isoformat() for offset in range(6, -1, -1)]
    uploads_by_day: Dict[str, int] = {k: 0 for k in day_keys}
    messages_by_day: Dict[str, int] = {k: 0 for k in day_keys}

    for doc in docs:
        day = doc.created_at.date().isoformat()
        if day in uploads_by_day:
            uploads_by_day[day] += 1

    user_conv_ids = [c.id for c in convs]
    if user_conv_ids:
        all_msgs = db.scalars(select(Message).where(Message.conversation_id.in_(user_conv_ids))).all()
        for msg in all_msgs:
            day = msg.created_at.date().isoformat()
            if day in messages_by_day:
                messages_by_day[day] += 1

    activity_series = [
        ActivityPoint(
            date=day[5:],  # MM-DD compact display
            uploads=uploads_by_day[day],
            messages=messages_by_day[day],
        )
        for day in day_keys
    ]

    return DashboardStatsResponse(
        total_documents=len(docs),
        ready_documents=ready_count,
        processing_documents=processing_count,
        failed_documents=failed_count,
        total_pages_indexed=total_pages,
        total_conversations=len(convs),
        total_messages=total_messages,
        recent_documents=[serialize_document(d) for d in docs[:5]],
        recent_conversations=[serialize_conversation_summary(c) for c in convs[:5]],
        activity_series=activity_series,
    )
