from datetime import datetime
from typing import List, Literal, Optional
from pydantic import BaseModel, ConfigDict, Field


class CitationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: Optional[str] = None
    document_id: str
    document_name: str
    page_number: int
    chunk_index: int
    excerpt: str
    relevance_score: float


class ChatMessageResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    conversation_id: str
    role: Literal["user", "assistant"]
    content: str
    provider_used: Optional[str] = None
    model_used: Optional[str] = None
    is_grounded: bool = True
    citations: List[CitationResponse] = Field(default_factory=list)
    suggested_questions: List[str] = Field(default_factory=list)
    user_feedback: Optional[Literal["up", "down"]] = None
    created_at: datetime


class ConversationSummaryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    title: str
    mode: Literal["qa", "study"]
    document_ids: List[str]
    message_count: int
    created_at: datetime
    updated_at: datetime


class ConversationDetailResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    title: str
    mode: Literal["qa", "study"]
    document_ids: List[str]
    messages: List[ChatMessageResponse]
    created_at: datetime
    updated_at: datetime


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=4000)
    conversation_id: Optional[str] = None
    document_ids: List[str] = Field(..., min_length=1)
    top_k: Optional[int] = Field(default=None, ge=1, le=20)
    llm_provider: Optional[Literal["gemini", "claude", "mock"]] = None
    regenerate_from_message_id: Optional[str] = None


class ChatResponse(BaseModel):
    conversation_id: str
    user_message: ChatMessageResponse
    assistant_message: ChatMessageResponse


class FeedbackRequest(BaseModel):
    rating: Literal["up", "down"]
    comment: Optional[str] = Field(default=None, max_length=1000)
