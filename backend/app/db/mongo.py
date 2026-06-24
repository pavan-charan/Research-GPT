import os
import json
import logging
from pathlib import Path
from pymongo import MongoClient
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
        doc_id = document.get("_id") or document.get("id") or document.get("PaperID") or document.get("paper_id") or document.get("ReviewID") or document.get("PresentationID")
        if not doc_id:
            import uuid
            doc_id = str(uuid.uuid4())
            document["_id"] = doc_id
        
        doc_id = str(doc_id)
        filepath = self._file_path(doc_id)
        with open(filepath, "w", encoding="utf-8") as f:
            json.dump(document, f, indent=2, default=str)
        return type("InsertResult", (object,), {"inserted_id": doc_id})()

    def find_one(self, query: dict) -> dict:
        # Simple query matcher
        for file in self.directory.glob("*.json"):
            try:
                with open(file, "r", encoding="utf-8") as f:
                    doc = json.load(f)
                
                # Check match
                match = True
                for k, v in query.items():
                    if doc.get(k) != v:
                        match = False
                        break
                if match:
                    return doc
            except Exception:
                continue
        return None

    def find(self, query: dict = None) -> list:
        results = []
        for file in self.directory.glob("*.json"):
            try:
                with open(file, "r", encoding="utf-8") as f:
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
            except Exception:
                continue
        return results

    def update_one(self, query: dict, update: dict, upsert: bool = False):
        doc = self.find_one(query)
        if not doc:
            if upsert:
                # Create default based on query
                doc = query.copy()
            else:
                return type("UpdateResult", (object,), {"modified_count": 0})()

        # Apply update
        set_dict = update.get("$set", {})
        for k, v in set_dict.items():
            doc[k] = v

        self.insert_one(doc)
        return type("UpdateResult", (object,), {"modified_count": 1})()

    def delete_one(self, query: dict):
        doc = self.find_one(query)
        if doc:
            doc_id = doc.get("_id") or doc.get("id") or doc.get("PaperID") or doc.get("paper_id") or doc.get("ReviewID") or doc.get("PresentationID")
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


# Initialize Mongo Client
mongo_db = None

try:
    logger.info("Connecting to MongoDB...")
    client = MongoClient(settings.MONGODB_URL, serverSelectionTimeoutMS=2000)
    # Ping
    client.admin.command('ping')
    mongo_db = client[settings.MONGODB_DB_NAME]
    logger.info(f"Connected to MongoDB database: {settings.MONGODB_DB_NAME}")
except Exception as e:
    logger.warning(f"Failed to connect to MongoDB due to: {e}. Falling back to local JSON file store.")
    mongo_db = LocalJsonDb()
