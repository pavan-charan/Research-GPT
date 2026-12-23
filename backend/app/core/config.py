import secrets
from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    # App Settings
    HOST: str = "127.0.0.1"
    PORT: int = 8000
    DEBUG: bool = False
    FRONTEND_ORIGINS: str = "http://localhost:3000,http://127.0.0.1:3000"
    MAX_UPLOAD_MB: int = Field(default=25, ge=1, le=500)
    APP_NAME: str = "ResearchGPT"

    # Security
    JWT_SECRET: str = Field(
        default_factory=lambda: secrets.token_urlsafe(48), min_length=32
    )
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 1440

    # PostgreSQL
    DATABASE_URL: str = "sqlite:///./data/researchgpt.db"

    # MongoDB
    LOCAL_DOCUMENT_DIR: str = "./data/mongodb"
    MONGODB_URL: str = ""
    MONGODB_DB_NAME: str = "researchgpt"

    # Neo4j
    NEO4J_URI: str = ""
    NEO4J_USERNAME: str = "neo4j"
    NEO4J_PASSWORD: str = "researchpassword"

    # ChromaDB
    CHROMA_HOST: str = ""
    CHROMA_PORT: int = 8002

    # LLM API Keys
    GEMINI_API_KEY: str | None = None
    OPENAI_API_KEY: str | None = None
    ANTHROPIC_API_KEY: str | None = None
    ZAI_API_KEY: str | None = None
    ZHIPU_API_KEY: str | None = None
    GLM_API_KEY: str | None = None
    ZAI_MODEL: str = "glm-4.5-air"

    GEMINI_MODEL: str = "gemini-2.5-flash"
    OPENAI_MODEL: str = "gpt-4o-mini"
    ANTHROPIC_MODEL: str = "claude-sonnet-4-6"
    GEMINI_EMBEDDING_MODEL: str = "gemini-embedding-001"

    # Embeddings
    EMBEDDING_PROVIDER: str = "keyword"  # keyword, local, gemini, openai
    EMBEDDING_MODEL_NAME: str = "BAAI/bge-large-en-v1.5"

    # Storage
    STORAGE_PROVIDER: str = "local"  # local, s3
    LOCAL_STORAGE_DIR: str = "./data/storage"
    AWS_ACCESS_KEY_ID: str | None = None
    AWS_SECRET_ACCESS_KEY: str | None = None
    AWS_S3_BUCKET: str | None = None
    AWS_S3_ENDPOINT_URL: str | None = None

    model_config = SettingsConfigDict(
        env_file=(Path(__file__).resolve().parents[3] / ".env", ".env"),
        env_ignore_empty=True,
        env_file_encoding="utf-8",
        extra="ignore",
    )


settings = Settings()

# Ensure local directories exist
if settings.STORAGE_PROVIDER == "local":
    Path(settings.LOCAL_STORAGE_DIR).mkdir(parents=True, exist_ok=True)
