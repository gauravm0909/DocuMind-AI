from datetime import datetime
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, ConfigDict, Field


class ProcessingJobResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    status: str
    stage: str
    progress_pct: int
    ocr_pages_count: int
    chunks_created: int
    error_detail: Optional[str] = None
    started_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None


class DocumentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    filename: str
    original_filename: str
    file_size_bytes: int
    page_count: int
    status: str
    error_message: Optional[str] = None
    pdf_metadata: Dict[str, Any] = Field(default_factory=dict)
    created_at: datetime
    updated_at: datetime
    latest_job: Optional[ProcessingJobResponse] = None


class DocumentRenameRequest(BaseModel):
    filename: str = Field(..., min_length=1, max_length=200)


class DocumentSearchResult(BaseModel):
    document_id: str
    document_name: str
    page_number: int
    chunk_index: int
    excerpt: str
    relevance_score: float
