import os
from pathlib import Path
from typing import Optional
from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    # App Settings
    HOST: str = "0.0.0.0"
    PORT: int = 8000
    DEBUG: bool = True
    APP_NAME: str = "ResearchGPT"
    
    # Security
    JWT_SECRET: str = "super_secret_jwt_token_key_change_me_in_production_12345"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 1440
    
    # PostgreSQL
    DATABASE_URL: str = "postgresql://researchuser:researchpassword@localhost:5432/researchgpt"
    
    # MongoDB
    MONGODB_URL: str = "mongodb://localhost:27017"
    MONGODB_DB_NAME: str = "researchgpt"
    
    # Neo4j
    NEO4J_URI: str = "bolt://localhost:7687"
    NEO4J_USERNAME: str = "neo4j"
    NEO4J_PASSWORD: str = "researchpassword"
    
    # ChromaDB
    CHROMA_HOST: str = "localhost"
    CHROMA_PORT: int = 8002
    
    # LLM API Keys
    GEMINI_API_KEY: Optional[str] = None
    OPENAI_API_KEY: Optional[str] = None
    ANTHROPIC_API_KEY: Optional[str] = None
    ZAI_API_KEY: Optional[str] = None
    ZHIPU_API_KEY: Optional[str] = None
    GLM_API_KEY: Optional[str] = None
    ZAI_MODEL: str = "glm-4.5-air"
    
    # Embeddings
    EMBEDDING_PROVIDER: str = "local" # local, gemini, openai
    EMBEDDING_MODEL_NAME: str = "BAAI/bge-large-en-v1.5"
    
    # Storage
    STORAGE_PROVIDER: str = "local" # local, s3
    LOCAL_STORAGE_DIR: str = "./data/storage"
    AWS_ACCESS_KEY_ID: Optional[str] = None
    AWS_SECRET_ACCESS_KEY: Optional[str] = None
    AWS_S3_BUCKET: Optional[str] = None
    AWS_S3_ENDPOINT_URL: Optional[str] = None

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore"
    )

settings = Settings()

# Ensure local directories exist
if settings.STORAGE_PROVIDER == "local":
    Path(settings.LOCAL_STORAGE_DIR).mkdir(parents=True, exist_ok=True)
