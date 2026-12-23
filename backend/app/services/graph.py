"""Build a per-paper graph and combine shared entities within the requested project."""

import json
import logging

from app.core.llm import GenerationUnavailable, LLMService
from app.db.mongo import mongo_db
from app.db.neo4j import neo4j_driver
from app.db.postgres import SessionLocal
from app.models.postgres_models import Paper

logger = logging.getLogger(__name__)

# Only known labels are interpolated in graph queries.
FIELDS = {
    "authors": ("Author", "AUTHORED_BY"),
    "keywords": ("Topic", "COVERS"),
    "datasets": ("Dataset", "EVALUATED_ON"),
    "metrics": ("Metric", "MEASURES"),
    "methods": ("Method", "USES"),
    "institutions": ("Institution", "AFFILIATED_WITH"),
    "references": ("Reference", "CITES"),
}


class GraphService:
    @staticmethod
    def extract_and_load_relations(paper_id, text_sample):
        doc = mongo_db["parsed_papers"].find_one({"paper_id": paper_id})
        meta = doc["metadata"].copy()
        try:
            extracted = json.loads(
                LLMService.generate_text(
                    "Identify named entities explicitly mentioned in the paper. Return a JSON object with arrays of strings for methods, institutions, references, metrics, datasets, keywords and authors.\n"
                    + text_sample[:4000],
                    response_format="json",
                )
            )
            if isinstance(extracted, dict):
                for key, values in extracted.items():
                    if key in FIELDS and isinstance(values, list) and values:
                        meta[key] = values
        except (ValueError, TypeError, GenerationUnavailable):
            pass
        entities = []
        for key, (label, relation) in FIELDS.items():
            values = meta.get(key) or []
            if isinstance(values, str):
                values = values.split(",")
            if not isinstance(values, list):
                continue
            for value in values[:12]:
                if not isinstance(value, str) or value.strip().lower() in (
                    "",
                    "none",
                    "n/a",
                    "not specified",
                    "unknown authors",
                ):
                    continue
                entities.append(
                    {"name": value.strip()[:240], "label": label, "type": relation}
                )
        mongo_db["parsed_papers"].update_one(
            {"paper_id": paper_id}, {"$set": {"entities": entities}}
        )
        if neo4j_driver:
            try:
                with neo4j_driver.session() as session:
                    session.run(
                        "MERGE (p:Paper {paper_id:$id}) SET p.title=$title",
                        id=paper_id,
                        title=meta["title"],
                    ).consume()
                    for entity in entities:
                        session.run(
                            f"MATCH (p:Paper {{paper_id:$id}}) MERGE (e:{entity['label']} {{paper_id:$id,name:$name}}) "
                            f"MERGE (p)-[:{entity['type']}]->(e)",
                            id=paper_id,
                            name=entity["name"],
                        ).consume()
            except Exception:
                logger.warning(
                    "Graph database unavailable. Entities saved in parsed document."
                )

    @staticmethod
    def get_project_graph(project_id):
        with SessionLocal() as db:
            papers = (
                db.query(Paper.id, Paper.title)
                .filter_by(project_id=project_id, status="completed")
                .all()
            )
        nodes, edges = {}, {}
        indexed = {}
        if neo4j_driver:
            try:
                with neo4j_driver.session() as session:
                    records = session.run(
                        "MATCH (p:Paper)-[r]->(e) WHERE p.paper_id IN $ids AND p.paper_id=e.paper_id "
                        "RETURN p.paper_id AS pid, labels(e)[0] AS label, e.name AS name, type(r) AS type",
                        ids=[p.id for p in papers],
                    )
                    for row in records:
                        indexed.setdefault(row["pid"], []).append(dict(row))
            except Exception:
                logger.warning("Using document graph data.")
        for pid, title in papers:
            nodes[pid] = {
                "id": pid,
                "label": "Paper",
                "properties": {"name": title, "title": title},
            }
            entities = indexed.get(pid)
            if not entities:
                doc = mongo_db["parsed_papers"].find_one({"paper_id": pid}) or {}
                entities = doc.get("entities", [])
            for entity in entities:
                name = entity["name"]
                if not name:
                    continue
                key = entity["label"] + ":" + name.casefold()
                nodes[key] = {
                    "id": key,
                    "label": entity["label"],
                    "properties": {"name": name},
                }
                edges[pid, key] = {"source": pid, "target": key, "type": entity["type"]}
        return {"nodes": list(nodes.values()), "edges": list(edges.values())}

    @staticmethod
    def delete_paper_relations(project_id, paper_id):
        if neo4j_driver:
            with neo4j_driver.session() as session:
                session.run(
                    "MATCH (n {paper_id:$id}) DETACH DELETE n", id=paper_id
                ).consume()
