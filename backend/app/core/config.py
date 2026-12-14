from functools import lru_cache
from pathlib import Path
from typing import List

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables and .env."""

    model_config = SettingsConfigDict(
        env_file=(".env", "../.env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # Application
    APP_NAME: str = "DocuMind AI"
    APP_ENV: str = "development"
    DEBUG: bool = False
    API_HOST: str = "0.0.0.0"
    API_PORT: int = 8000
    CORS_ORIGINS: str = "http://localhost:5173,http://localhost:3000"

    # Security & JWT
    JWT_SECRET_KEY: str = "dev-insecure-secret-change-in-production-32chars-min"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 1440

    # Rate limits
    RATE_LIMIT_DEFAULT: str = "120/minute"
    RATE_LIMIT_AUTH: str = "20/minute"
    RATE_LIMIT_UPLOAD: str = "20/minute"
    RATE_LIMIT_CHAT: str = "30/minute"

    # Database
    DATABASE_URL: str = "sqlite:///./storage/documind.db"

    # Storage & PDF processing
    UPLOAD_DIR: str = "./storage/uploads"
    CHROMA_PERSIST_DIR: str = "./storage/chroma"
    MAX_UPLOAD_SIZE_MB: int = 25
    OCR_ENABLED: bool = False
    OCR_MIN_CHARS_PER_PAGE: int = 40
    TESSERACT_CMD: str = ""

    # RAG Chunking, Embeddings & Retrieval
    CHUNK_SIZE: int = 900
    CHUNK_OVERLAP: int = 150
    EMBEDDING_PROVIDER: str = "sentence_transformers"
    EMBEDDING_MODEL: str = "all-MiniLM-L6-v2"
    DEFAULT_TOP_K: int = 5
    MIN_RELEVANCE_SCORE: float = 0.20

    # LLM Providers
    LLM_PROVIDER: str = "gemini"
    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-2.5-flash"
    ANTHROPIC_API_KEY: str = ""
    CLAUDE_MODEL: str = "claude-3-5-sonnet-latest"
    LLM_TEMPERATURE: float = 0.2
    LLM_TIMEOUT_SECONDS: int = 45

    @field_validator("MAX_UPLOAD_SIZE_MB")
    @classmethod
    def validate_upload_limit(cls, v: int) -> int:
        if v < 1 or v > 200:
            raise ValueError("MAX_UPLOAD_SIZE_MB must be between 1 and 200")
        return v

    @property
    def cors_origin_list(self) -> List[str]:
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]

    @property
    def max_upload_size_bytes(self) -> int:
        return self.MAX_UPLOAD_SIZE_MB * 1024 * 1024

    def ensure_storage_dirs(self) -> None:
        Path(self.UPLOAD_DIR).mkdir(parents=True, exist_ok=True)
        Path(self.CHROMA_PERSIST_DIR).mkdir(parents=True, exist_ok=True)


@lru_cache
def get_settings() -> Settings:
    return Settings()
