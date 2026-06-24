import os
import json
import pytest
from app.services.parser import ParserService
from app.services.chunker import ChunkerService
from app.services.rag import RAGService
from app.services.agents import AgentWorkspace
from app.services.graph import GraphService
from app.core.llm import LLMService

def test_chunker_splitting():
    """Verify that ChunkerService splits documents recursively and preserves structures."""
    sample_paper = {
        "paper_id": "test_id",
        "pages": [
            {"page_number": 1, "text": "This is page 1 introduction text. " * 30},
            {"page_number": 2, "text": "This is page 2 experimental setup. " * 40}
        ],
        "sections": [
            {"name": "Introduction", "start_page": 1},
            {"name": "Methodology", "start_page": 2}
        ]
    }
    
    chunks = ChunkerService.chunk_paper(sample_paper, chunk_size=300, chunk_overlap=50)
    assert len(chunks) > 0
    assert chunks[0]["paper_id"] == "test_id"
    # Verify section mapping
    assert chunks[0]["section"] == "Introduction"
    assert chunks[-1]["section"] == "Methodology"

def test_query_expansion():
    """Verify that RAG query expansion triggers alternative questions."""
    expansions = RAGService._expand_query("What datasets are used in fake news detection?")
    assert isinstance(expansions, list)

def test_mock_llm_fallbacks():
    """Verify that LLMService handles fallbacks gracefully when keys are missing."""
    # Temporarily unset keys if any
    old_gemini = os.environ.get("GEMINI_API_KEY")
    old_openai = os.environ.get("OPENAI_API_KEY")
    if "GEMINI_API_KEY" in os.environ:
        del os.environ["GEMINI_API_KEY"]
    if "OPENAI_API_KEY" in os.environ:
        del os.environ["OPENAI_API_KEY"]

    try:
        response = LLMService.generate_text("parsing test sample metadata", response_format="json")
        data = json.loads(response)
        assert "title" in data
        assert "authors" in data
        
        slide_response = LLMService.generate_text("generate presentation slides details", response_format="json")
        slide_data = json.loads(slide_response)
        assert len(slide_data.get("slides", [])) > 0
    finally:
        if old_gemini:
            os.environ["GEMINI_API_KEY"] = old_gemini
        if old_openai:
            os.environ["OPENAI_API_KEY"] = old_openai

def test_agent_workspace_synthesis():
    """Verify that multi-agent synthesizer coordinates agent steps and formats reviews."""
    result = AgentWorkspace.run_synthesis(
        project_id="test_proj",
        paper_ids=["test_paper_1", "test_paper_2"],
        topic="Self-attention mechanisms in Transformer networks"
    )
    
    assert "literature_review" in result
    assert len(result["logs"]) > 0
    assert "Reader" in result["logs"][0] or "Orchestrator" in result["logs"][0] or "Invoked" in result["logs"][0]
