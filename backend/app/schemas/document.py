from datetime import datetime
from pydantic import BaseModel, Field

from app.models.document import DocumentStatus


class ListeningProgressResponse(BaseModel):
    position_seconds: float
    playback_rate: float
    completed: bool
    last_listened_at: datetime

    model_config = {"from_attributes": True}


class ListeningProgressUpdate(BaseModel):
    position_seconds: float = Field(ge=0.0)
    playback_rate: float = Field(default=1.0, ge=0.5, le=3.0)
    completed: bool = False


class DocumentSummary(BaseModel):
    id: str
    title: str
    original_filename: str
    file_size_bytes: int
    page_count: int | None
    word_count: int | None
    duration_seconds: float | None
    ocr_used: bool
    tts_provider: str
    tts_voice: str
    status: DocumentStatus
    progress_percent: int
    audio_available: bool = False
    error_message: str | None
    created_at: datetime
    updated_at: datetime
    listening_progress: ListeningProgressResponse | None = None

    model_config = {"from_attributes": True}


class DocumentDetail(DocumentSummary):
    extracted_text: str | None = None


class VoiceOption(BaseModel):
    id: str
    name: str
    locale: str
    gender: str
    provider: str
