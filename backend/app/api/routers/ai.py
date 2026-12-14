from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.config import get_settings
from app.core.rate_limit import limiter
from app.db.models import User
from app.db.session import get_db
from app.schemas.ai_study import (
    FlashcardGenerateRequest,
    FlashcardResponse,
    McqGenerateRequest,
    McqResponse,
    StudyMaterialRequest,
    StudyMaterialResponse,
    SummarizeRequest,
    SummaryResponse,
)
from app.services.study_service import (
    generate_flashcards,
    generate_mcqs,
    generate_study_materials,
    generate_summary,
)

router = APIRouter(prefix="/ai", tags=["AI & Study Mode"])
settings = get_settings()


@router.post("/summarize", response_model=SummaryResponse)
@limiter.limit(settings.RATE_LIMIT_CHAT)
def summarize_documents(
    request: Request,
    payload: SummarizeRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SummaryResponse:
    """Generate short, detailed, chapter-wise, or bullet-point document summaries."""
    return generate_summary(user=current_user, payload=payload, db=db)


@router.post("/generate-mcq", response_model=McqResponse)
@limiter.limit(settings.RATE_LIMIT_CHAT)
def create_mcqs(
    request: Request,
    payload: McqGenerateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> McqResponse:
    """Generate grounded multiple-choice practice questions from selected PDFs."""
    return generate_mcqs(user=current_user, payload=payload, db=db)


@router.post("/generate-flashcards", response_model=FlashcardResponse)
@limiter.limit(settings.RATE_LIMIT_CHAT)
def create_flashcards(
    request: Request,
    payload: FlashcardGenerateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> FlashcardResponse:
    """Generate grounded study flashcards with page citations."""
    return generate_flashcards(user=current_user, payload=payload, db=db)


@router.post("/study-materials", response_model=StudyMaterialResponse)
@limiter.limit(settings.RATE_LIMIT_CHAT)
def create_study_materials(
    request: Request,
    payload: StudyMaterialRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> StudyMaterialResponse:
    """Generate short/long Q&As, key definitions, revision notes, or simple concept explanations."""
    return generate_study_materials(user=current_user, payload=payload, db=db)
