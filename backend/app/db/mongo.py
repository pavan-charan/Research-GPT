import json
import logging
from pathlib import Path
from types import SimpleNamespace
from uuid import uuid4

from app.core.config import settings

logger = logging.getLogger(__name__)


# Fallback Mock client for Mongo if it's not running
class LocalJsonCollection:
    def __init__(self, directory: Path, name: str):
        self.directory = directory / name
        self.directory.mkdir(parents=True, exist_ok=True)

    def _file_path(self, doc_id: str) -> Path:
        return self.directory / f"{doc_id}.json"

    def insert_one(self, document: dict):
        # Ensure we have an ID
        doc_id = (
            document.get("_id")
            or document.get("id")
            or document.get("PaperID")
            or document.get("paper_id")
            or document.get("ReviewID")
            or document.get("PresentationID")
        )
        if not doc_id:
            import uuid

            doc_id = str(uuid.uuid4())
            document["_id"] = doc_id

        doc_id = str(doc_id)
        filepath = self._file_path(doc_id)
        temp = filepath.with_suffix(f".{uuid4()}.tmp")
        try:
            temp.write_text(json.dumps(document, default=str), encoding="utf-8")
            temp.replace(filepath)
        finally:
            temp.unlink(missing_ok=True)
        return type("InsertResult", (object,), {"inserted_id": doc_id})()

    def find_one(self, query: dict) -> dict:
        key = (
            query.get("_id")
            or query.get("paper_id")
            or query.get("presentation_id")
            or query.get("review_id")
        )
        if key and self.directory.name in {
            "parsed_papers",
            "presentations",
            "literature_reviews",
        }:
            path = self._file_path(key)
            if path.parent.resolve() != self.directory.resolve() or not path.is_file():
                return None
            doc = json.loads(path.read_text(encoding="utf-8"))
            return doc if all(doc.get(k) == v for k, v in query.items()) else None
        return next(iter(self.find(query)), None)

    def find(self, query: dict | None = None) -> list:
        results = []
        for file in self.directory.glob("*.json"):
            try:
                with open(file, encoding="utf-8") as f:
                    doc = json.load(f)
                if not query:
                    results.append(doc)
                    continue
                match = True
                for k, v in query.items():
                    if doc.get(k) != v:
                        match = False
                        break
                if match:
                    results.append(doc)
            except (OSError, ValueError):
                logger.warning("Could not read stored document %s", file.name)
        return results

    def update_one(self, query: dict, update: dict, upsert: bool = False):
        doc = self.find_one(query)
        if not doc:
            if upsert:
                # Create default based on query
                doc = query.copy()
            else:
                return SimpleNamespace(modified_count=0, matched_count=0)

        # Apply update
        set_dict = update.get("$set", {})
        for k, v in set_dict.items():
            doc[k] = v

        self.insert_one(doc)
        return SimpleNamespace(modified_count=1, matched_count=1)

    def delete_many(self, query: dict):
        for doc in self.find(query):
            self.delete_one({"_id": doc["_id"]})

    def delete_one(self, query: dict):
        doc = self.find_one(query)
        if doc:
            doc_id = (
                doc.get("_id")
                or doc.get("id")
                or doc.get("PaperID")
                or doc.get("paper_id")
                or doc.get("ReviewID")
                or doc.get("PresentationID")
            )
            filepath = self._file_path(str(doc_id))
            if filepath.exists():
                filepath.unlink()
                return type("DeleteResult", (object,), {"deleted_count": 1})()
        return type("DeleteResult", (object,), {"deleted_count": 0})()


class LocalJsonDb:
    def __init__(self, directory_path: str = "./data/mongodb"):
        self.directory = Path(directory_path)
        self.directory.mkdir(parents=True, exist_ok=True)

    def __getitem__(self, name: str) -> LocalJsonCollection:
        return LocalJsonCollection(self.directory, name)


if settings.MONGODB_URL:
    from pymongo import MongoClient

    client = MongoClient(settings.MONGODB_URL, serverSelectionTimeoutMS=5000)
    client.admin.command("ping")
    mongo_db = client[settings.MONGODB_DB_NAME]
else:
    mongo_db = LocalJsonDb(settings.LOCAL_DOCUMENT_DIR)
