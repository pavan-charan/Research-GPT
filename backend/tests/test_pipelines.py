import io
from pathlib import Path
from uuid import uuid4

import pymupdf
import pytest
from docx import Document
from fastapi.testclient import TestClient
from pptx import Presentation

from app.core.config import settings
from app.db.mongo import mongo_db
from app.main import app
from app.services.chunker import ChunkerService
from app.services.rag import RAGService


def client():
    c = TestClient(app, base_url="http://testserver/api/v1/")
    creds = {"email": f"{uuid4()}@example.com", "password": "test-registration"}
    assert (
        c.post("auth/register", json={**creds, "full_name": "Researcher"}).status_code
        == 201
    )
    token = c.post("auth/login-json", json=creds).json()["access_token"]
    c.headers.update({"Authorization": "Bearer " + token})
    return c


def project(c):
    response = c.post("projects/", json={"name": "Test"})
    assert response.status_code == 201
    return response.json()["id"]


def upload(
    c,
    pid,
    name="sample.txt",
    content=b"Observing bees\nYear: 2024\nKeywords: Biology\nOrchids attract bees.",
):
    r = c.post(
        "papers/upload", data={"project_id": pid}, files={"file": (name, content)}
    )
    assert r.is_success, r.text
    paper = c.get("papers/" + r.json()["id"]).json()
    assert paper["status"] == "completed", paper
    return paper["id"]


def test_chunks():
    data = {
        "paper_id": "p",
        "pages": [
            {"page_number": 1, "text": "a" * 100},
            {"page_number": 2, "text": "abc"},
        ],
        "sections": [{"name": "Methods", "start_page": 2}],
    }
    chunks = ChunkerService.chunk_paper(data, 30, 10)
    assert [len(x["text"]) for x in chunks] == [30, 30, 30, 30, 20, 3]
    assert chunks[-1]["section"] == "Methods"
    with pytest.raises(ValueError):
        ChunkerService.chunk_paper(data, 5, 5)
    assert RAGService._expand_query("text") == []


def test_workflow():
    c = client()
    assert not any(c.get("analytics/dashboard").json()["visuals"].values())
    assert c.post("projects/", json={"name": "  "}).status_code == 422
    pid = project(c)
    for name, data in [("test.jpg", b"no"), ("empty.txt", b"")]:
        assert c.post(
            "papers/upload", data={"project_id": pid}, files={"file": (name, data)}
        ).status_code in [413, 415]
    paper = upload(c, pid)
    assert c.get("projects/").json()[0]["paper_count"] == 1
    assert c.get(f"papers/?project_id={pid}").json()[0]["year"] == 2024
    assert c.get("analytics/dashboard").json()["visuals"]["publication_years"] == [
        {"year": "2024", "count": 1}
    ]
    assert c.get(f"graphs/?project_id={pid}").json()["edges"]
    assert (
        c.get(f"papers/{paper}/details")
        .json()["parsed_details"]["pages"][0]["text"]
        .startswith("Observing")
    )
    note = {"content": "Hello", "page_number": 1}
    assert c.post(f"papers/{paper}/annotations", json=note).is_success
    conv = c.post("chat/conversations", json={"project_id": pid}).json()["id"]
    chat = f"chat/conversations/{conv}"
    answer = c.post(chat + "/query", json={"query": "orchids"}).json()
    assert "Orchids attract bees" in answer["content"]
    assert answer["citations"][0]["page"] == 1
    assert not c.post(chat + "/query", json={"query": "octopus"}).json()["citations"]
    assert len(c.get(chat + "/messages").json()) == 4
    body = {
        "project_id": pid,
        "paper_ids": [paper],
        "topic": "A < B & C",
        "title": "Flowers",
    }
    review = "reviews/" + c.post("reviews/generate", json=body).json()["review_id"]
    assert b"Orchids" in c.get(review + "/export?format=md").content
    doc = Document(io.BytesIO(c.get(review + "/export").content))
    assert any("Orchids" in p.text for p in doc.paragraphs)
    with pymupdf.open(
        stream=c.get(review + "/export?format=pdf").content, filetype="pdf"
    ) as pdf:
        assert "Orchids" in pdf[0].get_text()
    pres = c.post("slides/generate", json=body).json()
    slides = "slides/" + pres["presentation_id"]
    assert "Orchids" in pres["slides"][1]["text"]
    pres["slides"][1]["title"] = "Updated"
    assert c.put(slides, json=pres).is_success
    deck = Presentation(io.BytesIO(c.get(slides + "/export").content))
    assert deck.slides[1].shapes.title.text == "Updated"

    other = client()
    for path in (
        review,
        slides,
        review + "/export",
        slides + "/export",
        f"papers/{paper}/details",
        chat + "/messages",
    ):
        assert other.get(path).status_code == 404
    assert other.put(slides, json=pres).status_code == 404
    assert other.post(chat + "/query", json={"query": "test"}).status_code == 404
    assert other.post(f"papers/{paper}/annotations", json=note).status_code == 404
    for path in [slides, review]:
        assert other.delete(path).status_code == 404
        assert (
            other.post(
                path.split("/")[0] + "/generate",
                json={**body, "project_id": project(other)},
            ).status_code
            == 400
        )
    assert c.delete("projects/" + pid).is_success
    assert not list((Path(settings.LOCAL_STORAGE_DIR) / pid).iterdir())
    assert not mongo_db["parsed_papers"].find_one({"paper_id": paper})
    for name in ("literature_reviews", "presentations"):
        assert not mongo_db[name].find({"project_id": pid})


def test_file_formats():
    c = client()
    pid = project(c)
    with pymupdf.open() as pdf:
        pdf.new_page().insert_text((42, 42), "First page")
        pdf.new_page().insert_text((42, 42), "Alpine glaciers")
        paper = upload(c, pid, "test.PDF", pdf.tobytes())
    assert RAGService.answer_query(pid, "glaciers")["citations"][0]["page"] == 2
    assert c.delete("papers/" + paper).is_success
    assert not RAGService.answer_query(pid, "glaciers")["citations"]
    doc = Document()
    doc.add_paragraph("short text")
    data = io.BytesIO()
    doc.save(data)
    upload(c, pid, "test.docx", data.getvalue())
    assert RAGService.answer_query(pid, "short")["citations"]


def test_invalid_files_and_accounts():
    c = client()
    pid = project(c)
    assert c.get("analytics/admin").status_code == 403
    bad = c.post(
        "papers/upload",
        data={"project_id": pid},
        files={"file": ("bad.pdf", b"invalid")},
    ).json()
    record = c.get("papers/" + bad["id"]).json()
    assert record["status"] == "failed" and record["error_message"]
    assert c.delete("papers/" + bad["id"]).is_success
    assert (
        c.post(
            "auth/register",
            json={
                "email": "bad@example.org",
                "password": "x" * 73,
                "full_name": "Test",
            },
        ).status_code
        == 422
    )
    assert (
        c.post(
            "auth/login-json", json={"email": "bad@example.org", "password": "wrong"}
        ).status_code
        == 401
    )
    assert (
        c.get("projects/", headers={"Authorization": "Bearer invalid"}).status_code
        == 401
    )


def test_optional_providers_and_hybrid_citations(monkeypatch):
    from app.core.llm import LLMService
    from app.services.embedder import EmbedderService

    c = client()
    pid = project(c)
    paper = upload(c, pid)
    monkeypatch.setattr(settings, "EMBEDDING_PROVIDER", "local")
    monkeypatch.setattr(
        EmbedderService,
        "vector_search",
        lambda *args: [
            {"paper_id": paper, "chunk_id": paper + "_c0", "text": "Stale index text"},
            {"paper_id": "old", "chunk_id": "old_c0", "text": "Deleted"},
        ],
    )

    def provider(prompt, system_instruction=None, response_format="text"):
        if response_format == "json":
            return "malformed"
        assert "Orchids" in prompt and "Stale" not in prompt and "Deleted" not in prompt
        return "Bees [1]"

    monkeypatch.setattr(LLMService, "generate_text", provider)
    answer = RAGService.answer_query(pid, "orchids")
    assert len(answer["retrieved_chunks"]) == 1
    assert answer["citations"][0]["paper_id"] == paper
    deck = c.post(
        "slides/generate", json={"project_id": pid, "paper_ids": [paper]}
    ).json()
    assert isinstance(deck["slides"], list) and "Orchids" in deck["slides"][1]["text"]


def test_agent_review_uses_source_and_style(monkeypatch):
    from app.core.llm import LLMService
    from app.services.agents import AgentWorkspace

    c = client()
    pid = project(c)
    paper = upload(c, pid)
    monkeypatch.setattr(LLMService, "enabled", lambda: True)

    def provider(prompt, system_instruction=None, response_format="text"):
        if response_format == "json":
            return "{}"
        assert "Orchids attract bees" in prompt and "Short" in prompt
        return "Review from sources"

    monkeypatch.setattr(LLMService, "generate_text", provider)
    state = AgentWorkspace.run_synthesis(pid, [paper], "Pollination", "Short")
    assert len(state["logs"]) == 6
    assert state["literature_review"] == "Review from sources"
