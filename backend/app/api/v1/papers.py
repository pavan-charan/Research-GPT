import logging
import shutil
import uuid
from datetime import datetime
from pathlib import Path

from fastapi import (
    APIRouter,
    BackgroundTasks,
    Depends,
    File,
    Form,
    HTTPException,
    UploadFile,
    status,
)
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session

from app.api.v1.access import owned_record
from app.core.config import settings
from app.core.security import get_current_user
from app.db.mongo import mongo_db
from app.db.postgres import get_db
from app.models.postgres_models import Annotation, Paper, Project, User
from app.services.chunker import ChunkerService
from app.services.embedder import EmbedderService
from app.services.graph import GraphService
from app.services.parser import ParserService

router = APIRouter()
logger = logging.getLogger(__name__)


# Response schemas
class PaperOut(BaseModel):
    id: str
    project_id: str
    title: str | None = None
    authors: str | None = None
    year: int | None = None
    journal: str | None = None
    doi: str | None = None
    size_bytes: int
    created_at: datetime
    status: str
    error_message: str | None = None

    model_config = ConfigDict(from_attributes=True)


class AnnotationCreate(BaseModel):
    content: str = Field(max_length=10000, pattern=r"\S")
    page_number: int = Field(ge=1)
    color: str = "yellow"
    highlight_ranges: list | None = None


class AnnotationOut(BaseModel):
    id: str
    paper_id: str
    user_id: str
    content: str
    page_number: int
    color: str
    highlight_ranges: list | None = None

    model_config = ConfigDict(from_attributes=True)


def process_paper_background(paper_id: str, file_path: str, project_id: str):
    """Background pipeline for parsing, chunking, embedding, and KG mapping."""
    # Fetch a clean db session
    from app.db.postgres import SessionLocal

    db = SessionLocal()

    paper = db.query(Paper).filter(Paper.id == paper_id).first()
    if not paper:
        db.close()
        return

    try:
        # 1. Parse paper and update SQL metadata
        logger.info(f"Background Job: Parsing {file_path}")
        paper.status = "parsing"
        db.commit()

        parsed_data = ParserService.parse_file(file_path, paper_id, paper.title)

        paper.title = parsed_data.get("title")
        paper.authors = parsed_data.get("authors")
        paper.year = parsed_data.get("year")
        paper.journal = parsed_data.get("journal")
        paper.doi = parsed_data.get("doi")

        # 2. Chunk paper
        logger.info("Background Job: Chunking text")
        paper.status = "embedding"
        db.commit()

        # Retrieve parsed document from MongoDB
        mongo_doc = mongo_db["parsed_papers"].find_one({"paper_id": paper_id})
        chunks = ChunkerService.chunk_paper(mongo_doc)

        # Save chunks index metadata in MongoDB for speedy BM25 indexing
        mongo_db["parsed_papers"].update_one(
            {"paper_id": paper_id},
            {"$set": {"chunk_refs": [c["chunk_id"] for c in chunks]}},
        )

        # 3. Vector Embed & Index in ChromaDB
        logger.info("Background Job: Indexing in ChromaDB")
        try:
            EmbedderService.add_chunks_to_vector_db(project_id, chunks)
        except Exception:
            logger.warning("Vector indexing unavailable. Keyword search is active.")

        # 4. Extract and load into Knowledge Graph
        logger.info("Background Job: Extracting Graph Relations")
        # Extract based on summary and sections mapping
        abstract_text = (
            (mongo_doc.get("metadata", {}).get("methodology") or "")
            + "\n"
            + mongo_doc.get("raw_text", "")[:4000]
        )
        GraphService.extract_and_load_relations(paper_id, abstract_text)

        paper.status = "completed"
        db.commit()
        logger.info(f"Background Job: Successfully parsed and indexed paper {paper_id}")

    except Exception as e:
        logger.error(f"Background Job: Failed processing paper {paper_id}. Error: {e}")
        db.rollback()
        paper = db.get(Paper, paper_id)
        if paper is None:
            return
        paper.status = "failed"
        paper.error_message = "Could not process this document. Check that it contains readable text and isn’t encrypted."
        db.commit()
    finally:
        db.close()


@router.get("/", response_model=list[PaperOut])
def list_papers(
    project_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    # Verify project ownership
    proj = (
        db.query(Project)
        .filter(Project.id == project_id, Project.user_id == current_user.id)
        .first()
    )
    if not proj:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Project not found."
        )

    return (
        db.query(Paper)
        .filter(Paper.project_id == project_id)
        .order_by(Paper.created_at.desc())
        .all()
    )


@router.post("/upload", response_model=PaperOut)
def upload_paper(
    background_tasks: BackgroundTasks,
    project_id: str = Form(...),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    # Verify project
    proj = (
        db.query(Project)
        .filter(Project.id == project_id, Project.user_id == current_user.id)
        .first()
    )
    if not proj:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Project not found."
        )

    # Save file locally
    paper_uuid = str(uuid.uuid4())
    upload_dir = Path(settings.LOCAL_STORAGE_DIR) / project_id
    upload_dir.mkdir(parents=True, exist_ok=True)

    name = Path(file.filename or "").name
    suffix = Path(name).suffix.lower()
    if suffix not in {".pdf", ".txt", ".docx"}:
        raise HTTPException(415, "Upload a PDF, DOCX or UTF-8 text file.")
    limit = settings.MAX_UPLOAD_MB * 1024 * 1024
    if not file.size or file.size > limit:
        raise HTTPException(
            413, f"Choose a non-empty file of up to {settings.MAX_UPLOAD_MB} MB."
        )
    file_path = upload_dir / f"{paper_uuid}{suffix}"
    size_bytes = file.size
    with file_path.open("wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

    # Create paper record
    new_paper = Paper(
        id=paper_uuid,
        project_id=project_id,
        title=name[:512],
        size_bytes=size_bytes,
        storage_url=str(file_path),
        status="uploading",
    )
    db.add(new_paper)
    try:
        db.commit()
    except Exception:
        file_path.unlink(missing_ok=True)
        raise
    db.refresh(new_paper)

    # Launch background task
    background_tasks.add_task(
        process_paper_background, paper_uuid, str(file_path), project_id
    )

    return new_paper


@router.get("/{paper_id}", response_model=PaperOut)
def get_paper(
    paper_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    paper = owned_record(db, current_user, Paper, paper_id)

    return paper


@router.get("/{paper_id}/details")
def get_paper_details(
    paper_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Fetches details including full parsed outline/metadata from Mongo."""
    paper = owned_record(db, current_user, Paper, paper_id)

    # MongoDB Document
    mongo_doc = mongo_db["parsed_papers"].find_one({"paper_id": paper_id})
    if not mongo_doc:
        return {**PaperOut.model_validate(paper).model_dump(), "parsed_details": None}

    # Remove large raw text to keep response light, keep sections metadata and pages list
    parsed_details = {
        "metadata": mongo_doc.get("metadata"),
        "sections": mongo_doc.get("sections"),
        "pages_count": len(mongo_doc.get("pages", [])),
        "pages": mongo_doc.get("pages", []),
    }
    return {
        "id": paper.id,
        "title": paper.title,
        "authors": paper.authors,
        "year": paper.year,
        "status": paper.status,
        "parsed_details": parsed_details,
    }


@router.delete("/{paper_id}")
def delete_paper(
    paper_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    paper = owned_record(db, current_user, Paper, paper_id)

    remove_assets(paper)
    db.delete(paper)
    db.commit()
    return {"message": "Paper deleted successfully."}


def check_idle(paper):
    if paper.status not in {"completed", "failed"}:
        raise HTTPException(409, "Wait for indexing to finish before deleting.")


def remove_assets(paper):
    check_idle(paper)
    EmbedderService.delete_paper_chunks(paper.project_id, paper.id)
    GraphService.delete_paper_relations(paper.project_id, paper.id)
    mongo_db["parsed_papers"].delete_one({"paper_id": paper.id})
    if paper.storage_url:
        path = Path(paper.storage_url).resolve()
        if path.is_relative_to(Path(settings.LOCAL_STORAGE_DIR).resolve()):
            path.unlink(missing_ok=True)


# --- Annotations Endpoints ---
@router.post("/{paper_id}/annotations", response_model=AnnotationOut)
def add_annotation(
    paper_id: str,
    anno: AnnotationCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    owned_record(db, current_user, Paper, paper_id)

    new_anno = Annotation(
        paper_id=paper_id,
        user_id=current_user.id,
        content=anno.content,
        page_number=anno.page_number,
        color=anno.color,
        highlight_ranges=anno.highlight_ranges,
    )
    db.add(new_anno)
    db.commit()
    db.refresh(new_anno)
    return new_anno


@router.get("/{paper_id}/annotations", response_model=list[AnnotationOut])
def get_annotations(
    paper_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    owned_record(db, current_user, Paper, paper_id)
    return (
        db.query(Annotation)
        .filter(Annotation.paper_id == paper_id, Annotation.user_id == current_user.id)
        .all()
    )
