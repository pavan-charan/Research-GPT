import re
from collections import Counter

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.llm import LLMService
from app.core.security import get_current_admin, get_current_user
from app.db.mongo import mongo_db
from app.db.postgres import get_db
from app.models.postgres_models import (
    ChatConversation,
    ChatMessage,
    Paper,
    Project,
    User,
)

router = APIRouter()


def metadata_string(meta, key):
    item = meta.get(key)
    if isinstance(item, list):
        return ", ".join(str(v) for v in item)
    return item if isinstance(item, str) else ""


@router.get("/dashboard")
def get_dashboard_analytics(
    db: Session = Depends(get_db), current_user: User = Depends(get_current_user)
):
    # 1. Base counts
    user_projects = db.query(Project).filter(Project.user_id == current_user.id).all()
    project_ids = [p.id for p in user_projects]

    total_projects = len(user_projects)

    papers_query = (
        db.query(Paper).filter(Paper.project_id.in_(project_ids)) if project_ids else []
    )
    total_papers = papers_query.count() if project_ids else 0
    papers_list = papers_query.all() if project_ids else []

    # Conversations & Messages count
    total_conversations = 0
    total_queries = 0
    if project_ids:
        convs = (
            db.query(ChatConversation)
            .filter(ChatConversation.project_id.in_(project_ids))
            .all()
        )
        total_conversations = len(convs)
        conv_ids = [c.id for c in convs]
        if conv_ids:
            total_queries = (
                db.query(ChatMessage)
                .filter(
                    ChatMessage.conversation_id.in_(conv_ids),
                    ChatMessage.sender == "user",
                )
                .count()
            )

    # 2. Aggregations from parsed paper metadata in MongoDB
    all_methods = []
    all_datasets = []
    all_keywords = []
    pub_years = []

    for paper in papers_list:
        mongo_doc = mongo_db["parsed_papers"].find_one({"paper_id": paper.id})
        if not mongo_doc or "metadata" not in mongo_doc:
            continue

        meta = mongo_doc["metadata"]

        # Methodology
        methods_str = metadata_string(meta, "methodology")
        # Extract keywords or parse methods
        if methods_str:
            # Quick split by comma or key phrases
            for word in [
                "hybrid",
                "dense",
                "sparse",
                "rerank",
                "rag",
                "cnn",
                "transformer",
                "bert",
                "lstm",
                "gnn",
            ]:
                if re.search(rf"\b{word}s?\b", methods_str, re.IGNORECASE):
                    all_methods.append(word.upper())

        # Datasets
        datasets_str = metadata_string(meta, "datasets")
        if datasets_str:
            for ds in datasets_str.split(","):
                cleaned = ds.strip().upper()
                if (
                    cleaned
                    and len(cleaned) < 20
                    and cleaned != "NOT SPECIFIED"
                    and cleaned != "NONE"
                ):
                    all_datasets.append(cleaned)

        # Keywords
        kw_str = metadata_string(meta, "keywords")
        if kw_str:
            for kw in kw_str.split(","):
                cleaned = kw.strip().title()
                if cleaned and len(cleaned) < 20:
                    all_keywords.append(cleaned)

        # Years
        year = meta.get("year")
        if year:
            try:
                pub_years.append(int(year))
            except (ValueError, TypeError):
                pass

    # Counts
    methods_counts = Counter(all_methods).most_common(5)
    datasets_counts = Counter(all_datasets).most_common(5)
    keywords_counts = Counter(all_keywords).most_common(6)
    years_counts = Counter(pub_years)

    # Format for charts
    methods_data = [{"name": name, "value": count} for name, count in methods_counts]
    datasets_data = [{"name": name, "value": count} for name, count in datasets_counts]
    keywords_data = [{"text": name, "value": count} for name, count in keywords_counts]

    # Years timeline sorted
    years_data = [
        {"year": str(y), "count": count} for y, count in sorted(years_counts.items())
    ]

    return {
        "recent_papers": [
            {
                "id": p.id,
                "project_id": p.project_id,
                "title": p.title,
                "authors": p.authors,
                "status": p.status,
                "created_at": p.created_at,
                "year": p.year,
                "size_bytes": p.size_bytes,
                "error_message": p.error_message,
            }
            for p in sorted(papers_list, key=lambda p: p.created_at, reverse=True)[:6]
        ],
        "summary": {
            "total_projects": total_projects,
            "ai_configured": LLMService.enabled(),
            "total_papers": total_papers,
            "total_conversations": total_conversations,
            "total_queries": total_queries,
        },
        "visuals": {
            "methods": methods_data,
            "datasets": datasets_data,
            "keywords": keywords_data,
            "publication_years": years_data,
        },
    }


@router.get("/admin")
def admin(
    db: Session = Depends(get_db), current_user: User = Depends(get_current_admin)
):
    return {
        "users": db.query(User).count(),
        "projects": db.query(Project).count(),
        "papers": db.query(Paper).count(),
        "failed": db.query(Paper).filter_by(status="failed").count(),
    }
