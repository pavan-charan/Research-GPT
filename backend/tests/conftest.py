"""Never touch a developer's databases, PDFs or model accounts during tests."""

import sys
from pathlib import Path
from tempfile import TemporaryDirectory

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
worker = TemporaryDirectory(ignore_cleanup_errors=True)
root = Path(worker.name)
from app.core.config import settings  # noqa: E402

settings.FRONTEND_ORIGINS = "http://127.0.0.1:3000"
settings.DATABASE_URL = f"sqlite:///{root.as_posix()}/tests.db"
settings.LOCAL_STORAGE_DIR = str(root / "storage")
settings.LOCAL_DOCUMENT_DIR = str(root / "documents")
settings.NEO4J_URI = settings.MONGODB_URL = ""
settings.EMBEDDING_PROVIDER = "keyword"
for field in type(settings).model_fields:
    if field.endswith("_API_KEY"):
        setattr(settings, field, None)


def pytest_sessionfinish(session, exitstatus):
    cleanup()


def cleanup():
    from app.db.postgres import engine

    engine.dispose()
    worker.cleanup()
