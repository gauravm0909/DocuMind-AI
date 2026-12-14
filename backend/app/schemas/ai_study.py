from typing import List, Literal, Optional
from pydantic import BaseModel, Field

from app.schemas.chat import CitationResponse

SummaryMode = Literal["short", "detailed", "chapter_wise", "important_points"]
StudyMaterialType = Literal[
    "short_answer",
    "long_answer",
    "key_definitions",
    "important_notes",
    "simple_explanation",
]
LLMProviderName = Literal["gemini", "claude", "mock"]


class SummarizeRequest(BaseModel):
    document_ids: List[str] = Field(..., min_length=1)
    mode: SummaryMode = "short"
    chapter_or_topic: Optional[str] = Field(default=None, max_length=250)
    llm_provider: Optional[LLMProviderName] = None


class SummarySection(BaseModel):
    title: str
    content: str
    citations: List[CitationResponse] = Field(default_factory=list)


class SummaryResponse(BaseModel):
    mode: SummaryMode
    document_names: List[str]
    overview: str
    sections: List[SummarySection]
    source_grounded_points: List[str]
    ai_enriched_takeaways: List[str]
    citations: List[CitationResponse]
    provider_used: str


class McqGenerateRequest(BaseModel):
    document_ids: List[str] = Field(..., min_length=1)
    count: int = Field(default=5, ge=1, le=15)
    topic: Optional[str] = Field(default=None, max_length=250)
    difficulty: Literal["easy", "medium", "hard"] = "medium"
    llm_provider: Optional[LLMProviderName] = None


class McqItem(BaseModel):
    id: str
    question: str
    options: List[str] = Field(..., min_length=4, max_length=4)
    correct_index: int = Field(..., ge=0, le=3)
    source_supported_explanation: str
    ai_enriched_note: str
    citation: CitationResponse


class McqResponse(BaseModel):
    topic: Optional[str] = None
    questions: List[McqItem]
    provider_used: str


class FlashcardGenerateRequest(BaseModel):
    document_ids: List[str] = Field(..., min_length=1)
    count: int = Field(default=5, ge=1, le=15)
    topic: Optional[str] = Field(default=None, max_length=250)
    llm_provider: Optional[LLMProviderName] = None


class FlashcardItem(BaseModel):
    id: str
    front: str
    back: str
    hint: Optional[str] = None
    source_grounded: bool = True
    ai_enriched_tip: Optional[str] = None
    citation: CitationResponse


class FlashcardResponse(BaseModel):
    topic: Optional[str] = None
    flashcards: List[FlashcardItem]
    provider_used: str


class StudyMaterialRequest(BaseModel):
    document_ids: List[str] = Field(..., min_length=1)
    material_type: StudyMaterialType
    topic: Optional[str] = Field(default=None, max_length=250)
    count: int = Field(default=5, ge=1, le=15)
    llm_provider: Optional[LLMProviderName] = None


class StudyMaterialEntry(BaseModel):
    title: str
    answer_or_notes: str
    source_grounded_facts: List[str] = Field(default_factory=list)
    ai_enriched_elaboration: Optional[str] = None
    citations: List[CitationResponse] = Field(default_factory=list)


class StudyMaterialResponse(BaseModel):
    material_type: StudyMaterialType
    topic: Optional[str] = None
    items: List[StudyMaterialEntry]
    provider_used: str
