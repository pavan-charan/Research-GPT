from functools import lru_cache

from app.core.config import settings


@lru_cache
def get_chroma():
    import chromadb

    if settings.CHROMA_HOST:
        return chromadb.HttpClient(host=settings.CHROMA_HOST, port=settings.CHROMA_PORT)
    return chromadb.PersistentClient(path="./data/chromadb")
