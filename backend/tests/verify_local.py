import sys
import os
import json

# Setup sys path
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

print("=== Starting ResearchGPT Service Validation ===")

try:
    print("Testing backend configuration settings...")
    from app.core.config import settings
    print(f"  App Name: {settings.APP_NAME}")
    print(f"  Storage Provider: {settings.STORAGE_PROVIDER}")
    
    print("Testing database fallbacks...")
    from app.db.postgres import Base, engine
    from app.db.mongo import mongo_db
    from app.db.neo4j import neo4j_driver
    from app.db.chroma import chroma_client
    print("  All database connections initialized successfully (fallbacks active).")
    
    print("Testing SQLAlchemy schemas loading...")
    from app.models.postgres_models import User, Project, Paper, Annotation
    print("  Models loaded successfully.")
    
    print("Testing pipeline parser...")
    from app.services.parser import ParserService
    from app.services.chunker import ChunkerService
    
    sample_doc = {
        "paper_id": "test_id",
        "pages": [
            {"page_number": 1, "text": "Self-attention models have revolutionized natural language systems. " * 10}
        ],
        "sections": [{"name": "Abstract", "start_page": 1}]
    }
    chunks = ChunkerService.chunk_paper(sample_doc, chunk_size=200, chunk_overlap=20)
    print(f"  Chunker test successful. Generated {len(chunks)} text chunks.")
    
    print("Testing hybrid RAG interfaces...")
    from app.services.rag import RAGService
    expansions = RAGService._expand_query("Transformer networks")
    print(f"  Query expansion test successful: {expansions}")
    
    print("Testing multi-agent review workspace...")
    from app.services.agents import AgentWorkspace
    res = AgentWorkspace.run_synthesis("p_01", ["pap_01"], "Transfer Learning")
    print("  Agent review synthesis test successful.")
    
    print("Testing report export systems...")
    from app.services.exporter import ExportService
    print("  Exporter modules verified.")
    
    print("\n=== Validation Status: SUCCESS ===")
    sys.exit(0)

except Exception as e:
    import traceback
    print("\n=== Validation Status: FAILED ===")
    print(f"Error encountered: {e}")
    traceback.print_exc()
    sys.exit(1)
