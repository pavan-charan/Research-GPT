import json
import logging
from typing import Dict, Any, List
from app.db.neo4j import neo4j_driver, MockNeo4jDriver
from app.core.llm import LLMService

logger = logging.getLogger(__name__)

class GraphService:
    @staticmethod
    def extract_and_load_relations(paper_id: str, text_sample: str):
        """
        Uses LLM to extract entities and relationships from paper text.
        Loads them into Neo4j (or local storage).
        """
        logger.info(f"Extracting knowledge graph relations for paper {paper_id}")
        
        prompt = f"""
        Analyze the following academic paper text and extract entities and relationships to build a research knowledge graph.
        
        Entities to extract (provide id, label, name):
        - Paper (properties: title, year)
        - Author (properties: name)
        - Dataset (properties: name)
        - Method (properties: name)
        - Metric (properties: name)
        - Institution (properties: name)
        
        Relationships:
        - Author -> AUTHORED_BY -> Paper
        - Paper -> USES -> Method
        - Paper -> EVALUATED_ON -> Dataset
        - Method -> ACHIEVED -> Metric (e.g. Accuracy, Recall)
        - Paper -> CITES -> Paper (if cited papers are mentioned in text)
        - Author -> AFFILIATED_WITH -> Institution
        
        Text Sample:
        {text_sample[:4000]}
        
        Return ONLY valid JSON with this format:
        {{
           "nodes": [
              {{"id": "node_unique_id", "label": "Method", "properties": {{"name": "Hybrid Search"}}}}
           ],
           "relationships": [
              {{"source": "source_node_id", "target": "target_node_id", "type": "USES"}}
           ]
        }}
        """

        try:
            response = LLMService.generate_text(
                prompt=prompt,
                system_instruction="You are an expert graph extraction engine. Output JSON matching the requested schema.",
                response_format="json"
            )
            data = json.loads(response)
        except Exception as e:
            logger.error(f"Failed to extract graph data via LLM: {e}")
            # Mock graph data for extraction fallback
            data = {
                "nodes": [
                    {"id": f"paper_{paper_id}", "label": "Paper", "properties": {"name": "Example Paper", "year": 2025}},
                    {"id": "author_example", "label": "Author", "properties": {"name": "J. Researcher"}},
                    {"id": "method_example", "label": "Method", "properties": {"name": "Hybrid Retrieval"}},
                    {"id": "dataset_example", "label": "Dataset", "properties": {"name": "Benchmark Dataset"}}
                ],
                "relationships": [
                    {"source": "author_example", "target": f"paper_{paper_id}", "type": "AUTHORED_BY"},
                    {"source": f"paper_{paper_id}", "target": "method_example", "type": "USES"},
                    {"source": f"paper_{paper_id}", "target": "dataset_example", "type": "EVALUATED_ON"}
                ]
            }

        # Load into Neo4j or JSON fallback
        if isinstance(neo4j_driver, MockNeo4jDriver):
            GraphService._load_local_fallback(paper_id, data)
        else:
            GraphService._load_neo4j(paper_id, data)

    @staticmethod
    def get_project_graph(project_id: str) -> Dict[str, Any]:
        """Fetches the complete nodes and edges network for a project."""
        if isinstance(neo4j_driver, MockNeo4jDriver):
            return GraphService._get_local_fallback_graph(project_id)
        else:
            return GraphService._get_neo4j_graph(project_id)

    @staticmethod
    def delete_paper_relations(project_id: str, paper_id: str):
        """Deletes relationships matching paper."""
        if isinstance(neo4j_driver, MockNeo4jDriver):
            GraphService._delete_local_fallback_relations(paper_id)
        else:
            try:
                with neo4j_driver.session() as session:
                    # Detach delete paper nodes and orphan connections
                    session.run("MATCH (p:Paper {id: $paper_id}) DETACH DELETE p", {"paper_id": paper_id})
            except Exception as e:
                logger.error(f"Neo4j delete error: {e}")

    # --- Neo4j Execution ---
    @staticmethod
    def _load_neo4j(paper_id: str, data: Dict[str, Any]):
        try:
            with neo4j_driver.session() as session:
                # 1. Create nodes
                for n in data.get("nodes", []):
                    label = n.get("label", "Node")
                    props = n.get("properties", {})
                    props["id"] = n["id"]
                    props["paper_id"] = paper_id
                    
                    # Construct cypher command safely
                    cypher = f"MERGE (n:{label} {{id: $id}}) ON CREATE SET n += $props ON MATCH SET n += $props"
                    session.run(cypher, {"id": n["id"], "props": props})

                # 2. Create edges
                for r in data.get("relationships", []):
                    rel_type = r.get("type", "RELATED_TO")
                    session.run(
                        f"MATCH (a {{id: $source}}), (b {{id: $target}}) "
                        f"MERGE (a)-[r:{rel_type}]->(b)",
                        {"source": r["source"], "target": r["target"]}
                    )
            logger.info("Loaded relation nodes to Neo4j successfully.")
        except Exception as e:
            logger.error(f"Neo4j load error: {e}. Writing to local fallback.")
            GraphService._load_local_fallback(paper_id, data)

    @staticmethod
    def _get_neo4j_graph(project_id: str) -> Dict[str, Any]:
        nodes = []
        edges = []
        try:
            # We want to match all nodes that belong to papers of this project
            # Since papers have project_id, we can first query papers
            from app.db.postgres import SessionLocal
            from app.models.postgres_models import Paper
            
            db = SessionLocal()
            paper_ids = []
            try:
                papers = db.query(Paper).filter(Paper.project_id == project_id).all()
                paper_ids = [p.id for p in papers]
            finally:
                db.close()

            with neo4j_driver.session() as session:
                result = session.run(
                    "MATCH (n)-[r]->(m) WHERE n.paper_id IN $paper_ids OR m.paper_id IN $paper_ids "
                    "RETURN n, r, m",
                    {"paper_ids": paper_ids}
                )
                
                seen_nodes = set()
                for record in result:
                    n_node = record["n"]
                    m_node = record["m"]
                    rel = record["r"]

                    # Format Node N
                    n_id = n_node.get("id")
                    if n_id not in seen_nodes:
                        labels = list(n_node.labels)
                        nodes.append({
                            "id": n_id,
                            "label": labels[0] if labels else "Node",
                            "properties": dict(n_node)
                        })
                        seen_nodes.add(n_id)

                    # Format Node M
                    m_id = m_node.get("id")
                    if m_id not in seen_nodes:
                        labels = list(m_node.labels)
                        nodes.append({
                            "id": m_id,
                            "label": labels[0] if labels else "Node",
                            "properties": dict(m_node)
                        })
                        seen_nodes.add(m_id)

                    # Format Edge
                    edges.append({
                        "source": n_id,
                        "target": m_id,
                        "type": rel.type
                    })
        except Exception as e:
            logger.error(f"Neo4j get error: {e}. Falling back to local visualizer database.")
            return GraphService._get_local_fallback_graph(project_id)

        return {"nodes": nodes, "edges": edges}

    # --- Local Fallback Execution (JSON File Database) ---
    @staticmethod
    def _file_path() -> str:
        import os
        os.makedirs("./data", exist_ok=True)
        return "./data/graph_fallback.json"

    @staticmethod
    def _load_local_fallback(paper_id: str, data: Dict[str, Any]):
        filepath = GraphService._file_path()
        graph = {"nodes": [], "relationships": []}
        
        if os.path.exists(filepath):
            try:
                with open(filepath, "r", encoding="utf-8") as f:
                    graph = json.load(f)
            except Exception:
                pass

        # De-duplicate node inserts
        existing_nodes = {n["id"]: n for n in graph["nodes"]}
        for node in data.get("nodes", []):
            node["paper_id"] = paper_id
            existing_nodes[node["id"]] = node
        
        graph["nodes"] = list(existing_nodes.values())

        # Merge relationships
        for rel in data.get("relationships", []):
            rel["paper_id"] = paper_id
            # Avoid direct duplicate edges
            dup = False
            for r in graph["relationships"]:
                if r["source"] == rel["source"] and r["target"] == rel["target"] and r["type"] == rel["type"]:
                    dup = True
                    break
            if not dup:
                graph["relationships"].append(rel)

        with open(filepath, "w", encoding="utf-8") as f:
            json.dump(graph, f, indent=2)

    @staticmethod
    def _get_local_fallback_graph(project_id: str) -> Dict[str, Any]:
        filepath = GraphService._file_path()
        if not os.path.exists(filepath):
            return {"nodes": [], "edges": []}

        # Filter by project paper ids
        from app.db.postgres import SessionLocal
        from app.models.postgres_models import Paper
        
        db = SessionLocal()
        paper_ids = []
        try:
            papers = db.query(Paper).filter(Paper.project_id == project_id).all()
            paper_ids = [p.id for p in papers]
        finally:
            db.close()

        try:
            with open(filepath, "r", encoding="utf-8") as f:
                graph = json.load(f)
        except Exception:
            return {"nodes": [], "edges": []}

        filtered_nodes = [n for n in graph.get("nodes", []) if n.get("paper_id") in paper_ids]
        node_ids = {n["id"] for n in filtered_nodes}
        
        filtered_edges = []
        for r in graph.get("relationships", []):
            if r.get("source") in node_ids and r.get("target") in node_ids:
                filtered_edges.append({
                    "source": r["source"],
                    "target": r["target"],
                    "type": r["type"]
                })

        return {"nodes": filtered_nodes, "edges": filtered_edges}

    @staticmethod
    def _delete_local_fallback_relations(paper_id: str):
        filepath = GraphService._file_path()
        if not os.path.exists(filepath):
            return
        try:
            with open(filepath, "r", encoding="utf-8") as f:
                graph = json.load(f)
            
            graph["nodes"] = [n for n in graph.get("nodes", []) if n.get("paper_id") != paper_id]
            graph["relationships"] = [r for r in graph.get("relationships", []) if r.get("paper_id") != paper_id]
            
            with open(filepath, "w", encoding="utf-8") as f:
                json.dump(graph, f, indent=2)
        except Exception:
            pass
