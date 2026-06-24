import uuid
import json
import logging
import io
from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
from typing import List, Dict, Any
from pydantic import BaseModel
from app.db.postgres import get_db
from app.models.postgres_models import Project, User
from app.core.security import get_current_user
from app.core.llm import LLMService
from app.services.exporter import ExportService
from app.db.mongo import mongo_db

router = APIRouter()
logger = logging.getLogger(__name__)

class SlideItem(BaseModel):
    title: str
    text: str
    layout: str = "bullets" # title, bullets
    speaker_notes: Optional[str] = None

# Import Optional from typing
from typing import Optional

class PresentationCreate(BaseModel):
    project_id: str
    paper_ids: List[str]
    title: str = "Research Findings Summary"

class PresentationUpdate(BaseModel):
    title: str
    slides: List[Dict[str, Any]]

@router.post("/generate")
def generate_presentation(
    body: PresentationCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    # Verify project
    proj = db.query(Project).filter(Project.id == body.project_id, Project.user_id == current_user.id).first()
    if not proj:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")

    if not body.paper_ids:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Select at least one paper.")

    # 1. Compile some abstract texts for slide formatting context
    context = ""
    for pid in body.paper_ids:
        doc = mongo_db["parsed_papers"].find_one({"paper_id": pid})
        if doc:
            meta = doc.get("metadata", {})
            context += f"Paper Title: {meta.get('title')}\nAbstract Methodology: {meta.get('methodology')}\nAbstract Results: {meta.get('results')}\n\n"

    # 2. Invoke LLM to generate slides array
    prompt = f"""
    You are an academic slide generation engine. Create a presentation based on the following papers.
    Generate a slide structure with exactly 6 slides.
    
    Slide outlines:
    1. Title Slide (Topic: {body.title})
    2. Introduction & Problem Statement
    3. Methodology & Core Architecture
    4. Evaluated Benchmarks & Datasets
    5. Main Claims & Experimental Results
    6. Future Work, Limitations & Conclusion
    
    Papers Context:
    {context}
    
    Return ONLY a JSON object with this exact key structure:
    {{
       "slides": [
          {{"title": "Slide Title", "text": "bullet line 1\\nbullet line 2\\nbullet line 3", "layout": "bullets", "speaker_notes": "notes"}}
       ]
    }}
    Note: For title slide layout use "title". For others, use "bullets".
    """

    try:
        response = LLMService.generate_text(
            prompt=prompt,
            system_instruction="You are a professional slide designer. Output valid JSON.",
            response_format="json"
        )
        data = json.loads(response)
        slides = data.get("slides", [])
    except Exception as e:
        logger.error(f"Slide generation failed: {e}")
        # Default mock slides fallback
        res_fallback = LLMService._mock_response("slide", "json")
        slides = json.loads(res_fallback)

    presentation_id = str(uuid.uuid4())
    
    # 3. Store presentation in MongoDB
    mongo_doc = {
        "_id": presentation_id,
        "presentation_id": presentation_id,
        "project_id": body.project_id,
        "title": body.title,
        "slides": slides,
        "created_at": datetime.utcnow()
    }
    mongo_db["presentations"].insert_one(mongo_doc)

    return {
        "presentation_id": presentation_id,
        "title": body.title,
        "slides": slides,
        "created_at": mongo_doc["created_at"]
    }

@router.get("/")
def list_presentations(project_id: str, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    # Verify project
    proj = db.query(Project).filter(Project.id == project_id, Project.user_id == current_user.id).first()
    if not proj:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")

    presents = mongo_db["presentations"].find({"project_id": project_id})
    formatted = []
    for p in presents:
        formatted.append({
            "presentation_id": p["presentation_id"],
            "title": p["title"],
            "created_at": p.get("created_at")
        })
    return formatted

@router.get("/{presentation_id}")
def get_presentation(presentation_id: str, current_user: User = Depends(get_current_user)):
    pres = mongo_db["presentations"].find_one({"presentation_id": presentation_id})
    if not pres:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Presentation not found.")
    
    pres["_id"] = str(pres["_id"])
    return pres

@router.put("/{presentation_id}")
def update_presentation(
    presentation_id: str,
    body: PresentationUpdate,
    current_user: User = Depends(get_current_user)
):
    res = mongo_db["presentations"].update_one(
        {"presentation_id": presentation_id},
        {"$set": {"title": body.title, "slides": body.slides}}
    )
    if res.matched_count == 0:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Presentation not found.")
    return {"message": "Presentation updated successfully."}

@router.delete("/{presentation_id}")
def delete_presentation(presentation_id: str, current_user: User = Depends(get_current_user)):
    res = mongo_db["presentations"].delete_one({"presentation_id": presentation_id})
    if res.deleted_count == 0:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Presentation not found.")
    return {"message": "Presentation deleted successfully."}

@router.get("/{presentation_id}/export")
def export_presentation(presentation_id: str, current_user: User = Depends(get_current_user)):
    pres = mongo_db["presentations"].find_one({"presentation_id": presentation_id})
    if not pres:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Presentation not found.")

    title = pres["title"]
    slides = pres["slides"]

    file_data = ExportService.export_presentation_pptx(title, slides)
    
    return StreamingResponse(
        file_data,
        media_type="application/vnd.openxmlformats-officedocument.presentationml.presentation",
        headers={"Content-Disposition": f"attachment; filename=presentation_{presentation_id}.pptx"}
    )
