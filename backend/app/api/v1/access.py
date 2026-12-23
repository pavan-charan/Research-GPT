"""Shared project boundaries for SQL records and their document-store counterparts."""

from fastapi import HTTPException

from app.db.mongo import mongo_db
from app.models.postgres_models import ChatConversation, Paper, Project


def owned_project(db, user, project_id):
    project = db.query(Project).filter_by(id=project_id, user_id=user.id).first()
    if not project:
        raise HTTPException(404, "Project not found.")
    return project


def owned_record(db, user, model, record_id):
    record = (
        db.query(model)
        .join(Project)
        .filter(model.id == record_id, Project.user_id == user.id)
        .first()
    )
    if not record:
        name = "Conversation" if model is ChatConversation else "Paper"
        raise HTTPException(404, f"{name} not found.")
    return record


def selected_papers(db, user, project_id, ids):
    owned_project(db, user, project_id)
    if not ids or len(set(ids)) != len(ids):
        raise HTTPException(400, "Choose one or more distinct papers.")
    ready = (
        db.query(Paper)
        .filter(
            Paper.project_id == project_id,
            Paper.id.in_(ids),
            Paper.status == "completed",
        )
        .count()
    )
    if ready != len(ids):
        raise HTTPException(400, "Select only indexed papers from this project.")


def owned_document(db, user, collection, key, value):
    doc = mongo_db[collection].find_one({key: value})
    if not doc:
        raise HTTPException(404, "Document not found.")
    owned_project(db, user, doc["project_id"])
    return doc
