from typing import Literal, Optional
from pydantic import BaseModel, ConfigDict, Field


class UserSettingsResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    llm_provider: Literal["gemini", "claude", "mock"]
    llm_model: str
    top_k: int
    min_relevance_score: float
    chunk_size: int
    chunk_overlap: int
    ocr_enabled: bool
    theme: Literal["light", "dark"]


class UserSettingsUpdate(BaseModel):
    llm_provider: Optional[Literal["gemini", "claude", "mock"]] = None
    llm_model: Optional[str] = Field(default=None, min_length=2, max_length=120)
    top_k: Optional[int] = Field(default=None, ge=1, le=20)
    min_relevance_score: Optional[float] = Field(default=None, ge=0.0, le=0.95)
    chunk_size: Optional[int] = Field(default=None, ge=200, le=3000)
    chunk_overlap: Optional[int] = Field(default=None, ge=0, le=800)
    ocr_enabled: Optional[bool] = None
    theme: Optional[Literal["light", "dark"]] = None


class ActivityPoint(BaseModel):
    date: str
    uploads: int
    messages: int
