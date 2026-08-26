import os
import shutil
import uuid
import logging
from pathlib import Path
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form, BackgroundTasks, status
from sqlalchemy.orm import Session
from typing import List, Optional
from pydantic import BaseModel
from app.db.postgres import get_db
from app.models.postgres_models import Paper, Project, Annotation, User
from app.core.security import get_current_user
from app.core.config import settings
from app.services.parser import ParserService
from app.services.chunker import ChunkerService
from app.services.embedder import EmbedderService
from app.services.graph import GraphService
from app.db.mongo import mongo_db

router = APIRouter()
logger = logging.getLogger(__name__)

# Response schemas
class PaperOut(BaseModel):
    id: str
    project_id: str
    title: Optional[str] = None
    authors: Optional[str] = None
    year: Optional[str] = None
    journal: Optional[str] = None
    doi: Optional[str] = None
    size_bytes: int
    storage_url: str
    status: str
    error_message: Optional[str] = None
    
    class Config:
        from_attributes = True

class AnnotationCreate(BaseModel):
    content: str
    page_number: int
    color: str = "yellow"
    highlight_ranges: Optional[List] = None

class AnnotationOut(BaseModel):
    id: str
    paper_id: str
    user_id: str
    content: str
    page_number: int
    color: str
    highlight_ranges: Optional[List] = None
    
    class Config:
        from_attributes = True

def process_paper_background(paper_id: str, file_path: str, project_id: str):
    """Background pipeline for parsing, chunking, embedding, and KG mapping."""
    db = SessionLocal_instance = get_db()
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

        parsed_data = ParserService.parse_file(file_path, paper_id)
        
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
            {"$set": {"chunk_refs": [c["chunk_id"] for c in chunks]}}
        )

        # 3. Vector Embed & Index in ChromaDB
        logger.info("Background Job: Indexing in ChromaDB")
        EmbedderService.add_chunks_to_vector_db(project_id, chunks)

        # 4. Extract and load into Knowledge Graph
        logger.info("Background Job: Extracting Graph Relations")
        # Extract based on summary and sections mapping
        abstract_text = mongo_doc.get("metadata", {}).get("methodology", "") + "\n" + mongo_doc.get("raw_text", "")[:4000]
        GraphService.extract_and_load_relations(paper_id, abstract_text)

        paper.status = "completed"
        db.commit()
        logger.info(f"Background Job: Successfully parsed and indexed paper {paper_id}")

    except Exception as e:
        logger.error(f"Background Job: Failed processing paper {paper_id}. Error: {e}")
        paper.status = "failed"
        paper.error_message = str(e)
        db.commit()
    finally:
        db.close()

@router.get("/", response_model=List[PaperOut])
def list_papers(project_id: str, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    # Verify project ownership
    proj = db.query(Project).filter(Project.id == project_id, Project.user_id == current_user.id).first()
    if not proj:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")
    
    return db.query(Paper).filter(Paper.project_id == project_id).all()

@router.post("/upload", response_model=PaperOut)
def upload_paper(
    background_tasks: BackgroundTasks,
    project_id: str = Form(...),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    # Verify project
    proj = db.query(Project).filter(Project.id == project_id, Project.user_id == current_user.id).first()
    if not proj:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")

    # Save file locally
    paper_uuid = str(uuid.uuid4())
    upload_dir = Path(settings.LOCAL_STORAGE_DIR) / project_id
    upload_dir.mkdir(parents=True, exist_ok=True)
    
    # Keep original file name but clean it
    safe_filename = "".join([c for c in file.filename if c.isalnum() or c in ['.', '_', '-']])
    file_path = upload_dir / f"{paper_uuid}_{safe_filename}"

    with open(file_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

    # Calculate size
    size_bytes = os.path.getsize(file_path)

    # Create paper record
    new_paper = Paper(
        id=paper_uuid,
        project_id=project_id,
        title=file.filename,
        size_bytes=size_bytes,
        storage_url=str(file_path),
        status="uploading"
    )
    db.add(new_paper)
    db.commit()
    db.refresh(new_paper)

    # Launch background task
    background_tasks.add_task(process_paper_background, paper_uuid, str(file_path), project_id)

    return new_paper

@router.get("/{paper_id}", response_model=PaperOut)
def get_paper(paper_id: str, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    paper = db.query(Paper).filter(Paper.id == paper_id).first()
    if not paper:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Paper not found.")
        
    # Verify project owner
    proj = db.query(Project).filter(Project.id == paper.project_id, Project.user_id == current_user.id).first()
    if not proj:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")
    
    return paper

@router.get("/{paper_id}/details")
def get_paper_details(paper_id: str, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    """Fetches details including full parsed outline/metadata from Mongo."""
    paper = db.query(Paper).filter(Paper.id == paper_id).first()
    if not paper:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Paper not found.")
    
    # MongoDB Document
    mongo_doc = mongo_db["parsed_papers"].find_one({"paper_id": paper_id})
    if not mongo_doc:
        return {"paper": paper, "parsed_details": None}
    
    # Remove large raw text to keep response light, keep sections metadata and pages list
    parsed_details = {
        "metadata": mongo_doc.get("metadata"),
        "sections": mongo_doc.get("sections"),
        "pages_count": len(mongo_doc.get("pages", []))
    }
    return {
        "id": paper.id,
        "title": paper.title,
        "authors": paper.authors,
        "year": paper.year,
        "status": paper.status,
        "parsed_details": parsed_details
    }

@router.delete("/{paper_id}")
def delete_paper(paper_id: str, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    paper = db.query(Paper).filter(Paper.id == paper_id).first()
    if not paper:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Paper not found.")
        
    # Verify owner
    proj = db.query(Project).filter(Project.id == paper.project_id, Project.user_id == current_user.id).first()
    if not proj:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")

    # 1. Delete file physically
    if os.path.exists(paper.storage_url):
        try:
            os.remove(paper.storage_url)
        except Exception as ex:
            logger.warning(f"Could not delete physical file: {ex}")

    # 2. Delete vectors from Chroma
    EmbedderService.delete_paper_chunks(paper.project_id, paper.id)

    # 3. Delete knowledge graph relations
    GraphService.delete_paper_relations(paper.project_id, paper.id)

    # 4. Delete parsed documents from Mongo
    mongo_db["parsed_papers"].delete_one({"paper_id": paper.id})

    # 5. Delete SQL record
    db.delete(paper)
    db.commit()
    
    return {"message": "Paper deleted successfully."}

# --- Annotations Endpoints ---
@router.post("/{paper_id}/annotations", response_model=AnnotationOut)
def add_annotation(
    paper_id: str,
    anno: AnnotationCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    paper = db.query(Paper).filter(Paper.id == paper_id).first()
    if not paper:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Paper not found.")

    new_anno = Annotation(
        paper_id=paper_id,
        user_id=current_user.id,
        content=anno.content,
        page_number=anno.page_number,
        color=anno.color,
        highlight_ranges=anno.highlight_ranges
    )
    db.add(new_anno)
    db.commit()
    db.refresh(new_anno)
    return new_anno

@router.get("/{paper_id}/annotations", response_model=List[AnnotationOut])
def get_annotations(paper_id: str, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    return db.query(Annotation).filter(Annotation.paper_id == paper_id, Annotation.user_id == current_user.id).all()
