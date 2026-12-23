import uuid
from datetime import datetime

from sqlalchemy import JSON, Column, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import relationship

from app.db.postgres import Base


def generate_uuid():
    return str(uuid.uuid4())


class User(Base):
    __tablename__ = "users"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    email = Column(String(255), unique=True, nullable=False, index=True)
    password_hash = Column(String(255), nullable=False)
    full_name = Column(String(255), nullable=True)
    role = Column(String(50), default="researcher")  # researcher, admin
    created_at = Column(DateTime, default=datetime.utcnow)

    projects = relationship(
        "Project", back_populates="user", cascade="all, delete-orphan"
    )
    annotations = relationship(
        "Annotation", back_populates="user", cascade="all, delete-orphan"
    )
    analytics_logs = relationship(
        "AnalyticsLog", back_populates="user", cascade="all, delete-orphan"
    )


class Project(Base):
    __tablename__ = "projects"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    name = Column(String(255), nullable=False)
    description = Column(Text, nullable=True)
    user_id = Column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    created_at = Column(DateTime, default=datetime.utcnow)

    user = relationship("User", back_populates="projects")
    papers = relationship(
        "Paper", back_populates="project", cascade="all, delete-orphan"
    )
    conversations = relationship(
        "ChatConversation", back_populates="project", cascade="all, delete-orphan"
    )

    @property
    def paper_count(self):
        return len(self.papers)


class Paper(Base):
    __tablename__ = "papers"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    project_id = Column(
        String(36), ForeignKey("projects.id", ondelete="CASCADE"), nullable=False
    )
    title = Column(String(512), nullable=True)
    authors = Column(Text, nullable=True)  # Comma separated or string
    year = Column(Integer, nullable=True)
    journal = Column(String(255), nullable=True)
    doi = Column(String(100), nullable=True)
    size_bytes = Column(Integer, nullable=True)
    storage_url = Column(String(1024), nullable=True)
    status = Column(
        String(50), default="uploading"
    )  # uploading, parsing, embedding, completed, failed
    error_message = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    project = relationship("Project", back_populates="papers")
    annotations = relationship(
        "Annotation", back_populates="paper", cascade="all, delete-orphan"
    )


class Annotation(Base):
    __tablename__ = "annotations"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    paper_id = Column(
        String(36), ForeignKey("papers.id", ondelete="CASCADE"), nullable=False
    )
    user_id = Column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    content = Column(Text, nullable=True)  # Text content of the comment
    page_number = Column(Integer, nullable=True)
    color = Column(String(50), default="yellow")
    highlight_ranges = Column(
        JSON, nullable=True
    )  # JSON representing selection coordinates / offsets
    created_at = Column(DateTime, default=datetime.utcnow)

    paper = relationship("Paper", back_populates="annotations")
    user = relationship("User", back_populates="annotations")


class ChatConversation(Base):
    __tablename__ = "chat_conversations"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    project_id = Column(
        String(36), ForeignKey("projects.id", ondelete="CASCADE"), nullable=False
    )
    title = Column(String(255), default="New Conversation")
    created_at = Column(DateTime, default=datetime.utcnow)

    project = relationship("Project", back_populates="conversations")
    messages = relationship(
        "ChatMessage", back_populates="conversation", cascade="all, delete-orphan"
    )


class ChatMessage(Base):
    __tablename__ = "chat_messages"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    conversation_id = Column(
        String(36),
        ForeignKey("chat_conversations.id", ondelete="CASCADE"),
        nullable=False,
    )
    sender = Column(String(50), nullable=False)  # user, assistant
    content = Column(Text, nullable=False)
    citations = Column(
        JSON, nullable=True
    )  # List of citations: [{paper_id, paper_title, page, text}]
    created_at = Column(DateTime, default=datetime.utcnow)

    conversation = relationship("ChatConversation", back_populates="messages")


class AnalyticsLog(Base):
    __tablename__ = "analytics_logs"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    user_id = Column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    action_type = Column(
        String(100), nullable=False
    )  # e.g. upload_paper, ask_question, generate_review
    metadata_json = Column(JSON, nullable=True)
    timestamp = Column(DateTime, default=datetime.utcnow)

    user = relationship("User", back_populates="analytics_logs")
