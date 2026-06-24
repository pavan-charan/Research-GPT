from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import List, Optional
from pydantic import BaseModel
from app.db.postgres import get_db
from app.models.postgres_models import ChatConversation, ChatMessage, Project, User
from app.core.security import get_current_user
from app.services.rag import RAGService

router = APIRouter()

# Schema structures
class ConversationCreate(BaseModel):
    project_id: str
    title: str = "New Chat Session"

class ConversationOut(BaseModel):
    id: str
    project_id: str
    title: str
    created_at: Any
    
    class Config:
        from_attributes = True

# Import Any for type schemas
from typing import Any

class QueryRequest(BaseModel):
    query: str

class MessageOut(BaseModel):
    id: str
    conversation_id: str
    sender: str
    content: str
    citations: Optional[List] = None
    created_at: Any

    class Config:
        from_attributes = True

@router.get("/conversations", response_model=List[ConversationOut])
def get_conversations(project_id: str, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    # Verify project
    proj = db.query(Project).filter(Project.id == project_id, Project.user_id == current_user.id).first()
    if not proj:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")
    
    return db.query(ChatConversation).filter(ChatConversation.project_id == project_id).order_by(ChatConversation.created_at.desc()).all()

@router.post("/conversations", response_model=ConversationOut, status_code=status.HTTP_201_CREATED)
def create_conversation(conv_in: ConversationCreate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    # Verify project
    proj = db.query(Project).filter(Project.id == conv_in.project_id, Project.user_id == current_user.id).first()
    if not proj:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")
        
    new_conv = ChatConversation(
        project_id=conv_in.project_id,
        title=conv_in.title
    )
    db.add(new_conv)
    db.commit()
    db.refresh(new_conv)
    return new_conv

@router.delete("/conversations/{conversation_id}")
def delete_conversation(conversation_id: str, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    conv = db.query(ChatConversation).filter(ChatConversation.id == conversation_id).first()
    if not conv:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found.")
    
    proj = db.query(Project).filter(Project.id == conv.project_id, Project.user_id == current_user.id).first()
    if not proj:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")
        
    db.delete(conv)
    db.commit()
    return {"message": "Conversation deleted successfully."}

@router.get("/conversations/{conversation_id}/messages", response_model=List[MessageOut])
def get_messages(conversation_id: str, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    conv = db.query(ChatConversation).filter(ChatConversation.id == conversation_id).first()
    if not conv:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found.")
        
    return db.query(ChatMessage).filter(ChatMessage.conversation_id == conversation_id).order_by(ChatMessage.created_at.asc()).all()

@router.post("/conversations/{conversation_id}/query", response_model=MessageOut)
def ask_question(
    conversation_id: str,
    body: QueryRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    conv = db.query(ChatConversation).filter(ChatConversation.id == conversation_id).first()
    if not conv:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found.")

    # 1. Save user message to database
    user_msg = ChatMessage(
        conversation_id=conversation_id,
        sender="user",
        content=body.query
    )
    db.add(user_msg)
    db.commit()

    # 2. Invoke Hybrid RAG pipeline
    try:
        rag_response = RAGService.answer_query(conv.project_id, body.query)
        answer = rag_response["answer"]
        citations = rag_response["citations"]
    except Exception as e:
        import traceback
        traceback.print_exc()
        answer = f"I encountered an error querying the vector engine: {str(e)}"
        citations = []

    # If conversation title is default 'New Chat Session', update it with the query summarized
    if conv.title == "New Chat Session":
        conv.title = body.query[:50] + ("..." if len(body.query) > 50 else "")
        db.commit()

    # 3. Save assistant response to database
    assistant_msg = ChatMessage(
        conversation_id=conversation_id,
        sender="assistant",
        content=answer,
        citations=citations
    )
    db.add(assistant_msg)
    db.commit()
    db.refresh(assistant_msg)

    # Log analytics
    from app.models.postgres_models import AnalyticsLog
    log = AnalyticsLog(
        user_id=current_user.id,
        action_type="ask_question",
        metadata_json={"project_id": conv.project_id, "query_length": len(body.query)}
    )
    db.add(log)
    db.commit()

    return assistant_msg
