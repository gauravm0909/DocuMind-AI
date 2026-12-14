from typing import List
from pydantic import BaseModel

from app.schemas.chat import ConversationSummaryResponse
from app.schemas.document import DocumentResponse
from app.schemas.settings import ActivityPoint


class DashboardStatsResponse(BaseModel):
    total_documents: int
    ready_documents: int
    processing_documents: int
    failed_documents: int
    total_pages_indexed: int
    total_conversations: int
    total_messages: int
    recent_documents: List[DocumentResponse]
    recent_conversations: List[ConversationSummaryResponse]
    activity_series: List[ActivityPoint]
