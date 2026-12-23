import io
import logging
import uuid
from datetime import datetime
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.api.v1.access import owned_document, selected_papers
from app.core.security import get_current_user
from app.db.mongo import mongo_db
from app.db.postgres import get_db
from app.models.postgres_models import Project, User
from app.services.agents import AgentWorkspace
from app.services.exporter import ExportService

router = APIRouter()
logger = logging.getLogger(__name__)


class ReviewRequest(BaseModel):
    project_id: str
    paper_ids: list[str]
    topic: str = Field(pattern=r"\S", max_length=240)
    style: Literal["Short", "Detailed", "Academic"] = (
        "Academic"  # Short, Detailed, Academic
    )


@router.post("/generate")
def generate_review(
    body: ReviewRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    selected_papers(db, current_user, body.project_id, body.paper_ids)

    # 1. Run synthesis through Multi-Agent pipeline
    try:
        synthesis_result = AgentWorkspace.run_synthesis(
            body.project_id, body.paper_ids, body.topic, body.style
        )
    except Exception as e:
        logger.error(f"Synthesis failed: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not generate this review. Please retry.",
        ) from e

    review_id = str(uuid.uuid4())
    markdown_text = synthesis_result["literature_review"]

    # 2. Store report document in MongoDB
    mongo_doc = {
        "_id": review_id,
        "review_id": review_id,
        "project_id": body.project_id,
        "topic": body.topic,
        "style": body.style,
        "paper_ids": body.paper_ids,
        "markdown_content": markdown_text,
        "agent_logs": synthesis_result["logs"],
        "created_at": datetime.utcnow(),
    }
    mongo_db["literature_reviews"].insert_one(mongo_doc)

    # Log analytics
    from app.models.postgres_models import AnalyticsLog

    log = AnalyticsLog(
        user_id=current_user.id,
        action_type="generate_review",
        metadata_json={
            "project_id": body.project_id,
            "papers_count": len(body.paper_ids),
        },
    )
    db.add(log)
    db.commit()

    return {
        "review_id": review_id,
        "topic": body.topic,
        "style": body.style,
        "created_at": mongo_doc["created_at"],
    }


@router.get("/")
def list_reviews(
    project_id: str,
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

    reviews = mongo_db["literature_reviews"].find({"project_id": project_id})
    formatted = []
    for r in reviews:
        formatted.append(
            {
                "review_id": r["review_id"],
                "topic": r["topic"],
                "style": r["style"],
                "created_at": r.get("created_at"),
            }
        )
    return formatted


@router.get("/{review_id}")
def get_review(
    review_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    review = owned_document(
        db, current_user, "literature_reviews", "review_id", review_id
    )

    # Clean mongo properties
    review["_id"] = str(review["_id"])
    return review


@router.delete("/{review_id}")
def delete_review(
    review_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    owned_document(db, current_user, "literature_reviews", "review_id", review_id)
    res = mongo_db["literature_reviews"].delete_one({"review_id": review_id})
    if res.deleted_count == 0:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Literature review not found."
        )
    return {"message": "Review deleted successfully."}


@router.get("/{review_id}/export")
def export_review(
    review_id: str,
    format: str = "docx",
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    review = owned_document(
        db, current_user, "literature_reviews", "review_id", review_id
    )

    title = f"Literature Review - {review['topic']}"
    content = review["markdown_content"]

    if format.lower() not in {"pdf", "markdown", "md", "docx"}:
        raise HTTPException(400, "Choose PDF, Markdown or DOCX.")
    if format.lower() == "pdf":
        file_data = ExportService.export_review_pdf(title, content)
        media_type = "application/pdf"
        filename = f"literature_review_{review_id}.pdf"
    elif format.lower() == "markdown" or format.lower() == "md":
        file_data = io.BytesIO(f"# {title}\n\n{content}".encode())
        media_type = "text/markdown"
        filename = f"literature_review_{review_id}.md"
    else:  # Default docx
        file_data = ExportService.export_review_docx(title, content)
        media_type = (
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        )
        filename = f"literature_review_{review_id}.docx"

    return StreamingResponse(
        file_data,
        media_type=media_type,
        headers={"Content-Disposition": f"attachment; filename={filename}"},
    )
