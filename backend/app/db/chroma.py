import os
import logging
import chromadb
from app.core.config import settings

logger = logging.getLogger(__name__)

chroma_client = None

try:
    logger.info(f"Connecting to ChromaDB server at http://{settings.CHROMA_HOST}:{settings.CHROMA_PORT}...")
    chroma_client = chromadb.HttpClient(
        host=settings.CHROMA_HOST,
        port=str(settings.CHROMA_PORT)
    )
    # Check connection
    chroma_client.heartbeat()
    logger.info("Connected to ChromaDB server.")
except Exception as e:
    logger.warning(f"Failed to connect to ChromaDB server: {e}. Falling back to Local Persistent Client.")
    persist_dir = "./data/chromadb"
    os.makedirs(persist_dir, exist_ok=True)
    chroma_client = chromadb.PersistentClient(path=persist_dir)
    logger.info(f"Initialized local ChromaDB persistent store at {persist_dir}")
