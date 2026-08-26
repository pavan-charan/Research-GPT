import logging
import os
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.core.config import settings
from app.db.postgres import Base, engine

# Set up logging configuration
logging.basicConfig(
    level=logging.INFO if not settings.DEBUG else logging.DEBUG,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s"
)
logger = logging.getLogger(__name__)

# Import all models so they register with Base BEFORE create_all
from app.models.postgres_models import User, Project, Paper, Annotation, ChatConversation, ChatMessage, AnalyticsLog  # noqa: F401

# Create SQL Tables automatically on startup
try:
    logger.info("Bootstrapping relational database tables...")
    Base.metadata.create_all(bind=engine)
    logger.info("Relational database tables bootstrapped successfully.")
except Exception as e:
    logger.error(f"Error bootstrapping SQL tables: {e}")

app = FastAPI(
    title=settings.APP_NAME,
    description="ResearchGPT - Advanced Multi-Agent academic research assistant and hybrid RAG search tool",
    version="1.0.0",
    docs_url="/docs" if settings.DEBUG else None
)

# CORS configurations - dynamic regex matching for all local dev origins and ports
app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=r"https?://.*",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Import routes in a deferred manner or direct imports
from app.api.v1.auth import router as auth_router
from app.api.v1.projects import router as projects_router
from app.api.v1.papers import router as papers_router
from app.api.v1.chat import router as chat_router
from app.api.v1.reviews import router as reviews_router
from app.api.v1.graphs import router as graphs_router
from app.api.v1.slides import router as slides_router
from app.api.v1.analytics import router as analytics_router

# Include API Routers
app.include_router(auth_router, prefix="/api/v1/auth", tags=["Authentication"])
app.include_router(projects_router, prefix="/api/v1/projects", tags=["Projects"])
app.include_router(papers_router, prefix="/api/v1/papers", tags=["Papers"])
app.include_router(chat_router, prefix="/api/v1/chat", tags=["Research Chat"])
app.include_router(reviews_router, prefix="/api/v1/reviews", tags=["Literature Reviews"])
app.include_router(graphs_router, prefix="/api/v1/graphs", tags=["Knowledge Graphs"])
app.include_router(slides_router, prefix="/api/v1/slides", tags=["Slide Presentations"])
app.include_router(analytics_router, prefix="/api/v1/analytics", tags=["Dashboard Analytics"])

@app.get("/")
def read_root():
    return {"message": "Welcome to ResearchGPT API", "status": "operational"}
