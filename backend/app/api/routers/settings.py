from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.config import get_settings
from app.db.models import User, UserSettings
from app.db.session import get_db
from app.schemas.settings import UserSettingsResponse, UserSettingsUpdate

router = APIRouter(prefix="/settings", tags=["Settings"])


def get_or_create_user_settings(user: User, db: Session) -> UserSettings:
    existing = db.scalar(select(UserSettings).where(UserSettings.user_id == user.id))
    if existing:
        return existing

    app_settings = get_settings()
    created = UserSettings(
        user_id=user.id,
        llm_provider=app_settings.LLM_PROVIDER if app_settings.LLM_PROVIDER in {"gemini", "claude", "mock"} else "gemini",
        llm_model=app_settings.GEMINI_MODEL,
        top_k=app_settings.DEFAULT_TOP_K,
        min_relevance_score=app_settings.MIN_RELEVANCE_SCORE,
        chunk_size=app_settings.CHUNK_SIZE,
        chunk_overlap=app_settings.CHUNK_OVERLAP,
        ocr_enabled=app_settings.OCR_ENABLED,
    )
    db.add(created)
    db.commit()
    db.refresh(created)
    return created


@router.get("", response_model=UserSettingsResponse)
def get_user_settings(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> UserSettingsResponse:
    record = get_or_create_user_settings(current_user, db)
    return UserSettingsResponse.model_validate(record)


@router.put("", response_model=UserSettingsResponse)
def update_user_settings(
    payload: UserSettingsUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> UserSettingsResponse:
    record = get_or_create_user_settings(current_user, db)
    updates = payload.model_dump(exclude_unset=True)

    next_chunk_size = updates.get("chunk_size", record.chunk_size)
    next_overlap = updates.get("chunk_overlap", record.chunk_overlap)
    if next_overlap >= next_chunk_size:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="chunk_overlap must be smaller than chunk_size.",
        )

    for key, value in updates.items():
        setattr(record, key, value)

    db.add(record)
    db.commit()
    db.refresh(record)
    return UserSettingsResponse.model_validate(record)
