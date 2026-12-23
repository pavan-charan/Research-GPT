import json
import logging
from typing import Any, TypedDict

from app.core.llm import GenerationUnavailable, LLMService
from app.db.mongo import mongo_db
from app.db.postgres import SessionLocal
from app.models.postgres_models import Paper

logger = logging.getLogger(__name__)


# State definition
class AgentState(TypedDict):
    project_id: str
    paper_ids: list[str]
    style: str
    target_topic: str
    paper_texts: dict[str, str]  # paper_id -> sample text/abstracts
    paper_findings: dict[str, Any]
    methodology_findings: dict[str, Any]
    dataset_findings: dict[str, Any]
    critique_findings: dict[str, Any]
    gap_findings: dict[str, Any]
    literature_review: str
    logs: list[str]


class AgentWorkspace:
    @staticmethod
    def run_synthesis(
        project_id: str, paper_ids: list[str], topic: str, style: str = "Academic"
    ) -> dict[str, Any]:
        """
        Runs the full multi-agent synthesis graph using LangGraph structure.
        """
        logger.info(
            f"Starting multi-agent review synthesis on topic: '{topic}' for project {project_id}"
        )

        # Assemble texts
        paper_texts = {}
        db = SessionLocal()
        try:
            for pid in paper_ids:
                # Fetch title
                paper_rec = (
                    db.query(Paper)
                    .filter(
                        Paper.id == pid,
                        Paper.project_id == project_id,
                        Paper.status == "completed",
                    )
                    .first()
                )
                if not paper_rec:
                    raise ValueError("Indexed paper unavailable.")
                title = paper_rec.title

                # Fetch text from mongo
                mongo_doc = mongo_db["parsed_papers"].find_one({"paper_id": pid})
                if mongo_doc:
                    # Provide abstract and first section
                    sections = mongo_doc.get("sections", [])
                    intro_text = ""
                    for s in sections[:2]:
                        intro_text += f"\nSection: {s['name']}\n{s['text'][:1500]}"
                    paper_texts[pid] = f"Title: {title}\n{intro_text}"
                else:
                    raise ValueError("Parsed text unavailable.")
        finally:
            db.close()

        # Initialize State
        state: AgentState = {
            "project_id": project_id,
            "paper_ids": paper_ids,
            "target_topic": topic,
            "style": style,
            "paper_texts": paper_texts,
            "paper_findings": {},
            "methodology_findings": {},
            "dataset_findings": {},
            "critique_findings": {},
            "gap_findings": {},
            "literature_review": "",
            "logs": [],
        }

        if not LLMService.enabled():
            return AgentWorkspace._excerpts(state)
        # Try to run using LangGraph, fallback to simple sequential agent execution if package is not configured
        try:
            from langgraph.graph import END, StateGraph

            # Nodes
            def reader_node(s: AgentState):
                s["logs"].append("Invoked Paper Reader Agent.")
                s["paper_findings"] = AgentWorkspace._run_reader(s)
                return s

            def methodology_node(s: AgentState):
                s["logs"].append("Invoked Methodology Analyst Agent.")
                s["methodology_findings"] = AgentWorkspace._run_methodology(s)
                return s

            def dataset_node(s: AgentState):
                s["logs"].append("Invoked Dataset Expert Agent.")
                s["dataset_findings"] = AgentWorkspace._run_datasets(s)
                return s

            def critique_node(s: AgentState):
                s["logs"].append("Invoked Critique Agent.")
                s["critique_findings"] = AgentWorkspace._run_critique(s)
                return s

            def gap_node(s: AgentState):
                s["logs"].append("Invoked Research Gap Agent.")
                s["gap_findings"] = AgentWorkspace._run_gaps(s)
                return s

            def review_node(s: AgentState):
                s["logs"].append("Invoked Literature Review Agent.")
                s["literature_review"] = AgentWorkspace._run_reviewer_writer(s)
                return s

            # Graph definition
            builder = StateGraph(AgentState)
            builder.add_node("reader", reader_node)
            builder.add_node("methodology", methodology_node)
            builder.add_node("dataset", dataset_node)
            builder.add_node("critique", critique_node)
            builder.add_node("gap", gap_node)
            builder.add_node("reviewer", review_node)

            # Execution flow: reader -> methodology -> dataset -> critique -> gap -> reviewer
            builder.set_entry_point("reader")
            builder.add_edge("reader", "methodology")
            builder.add_edge("methodology", "dataset")
            builder.add_edge("dataset", "critique")
            builder.add_edge("critique", "gap")
            builder.add_edge("gap", "reviewer")
            builder.add_edge("reviewer", END)

            graph = builder.compile()
            final_state = graph.invoke(state)
            return final_state

        except GenerationUnavailable:
            return AgentWorkspace._excerpts(state)
        except ImportError:
            # Sequential Fallback Flow
            state["logs"].append("Paper Reader: analyzing documents...")
            state["paper_findings"] = AgentWorkspace._run_reader(state)

            state["logs"].append(
                "Methodology Analyst: inspecting math and design systems..."
            )
            state["methodology_findings"] = AgentWorkspace._run_methodology(state)

            state["logs"].append(
                "Dataset Expert: auditing evaluations and parameters..."
            )
            state["dataset_findings"] = AgentWorkspace._run_datasets(state)

            state["logs"].append("Critique Agent: auditing quality and flaws...")
            state["critique_findings"] = AgentWorkspace._run_critique(state)

            state["logs"].append("Research Gap Agent: detecting unaddressed niches...")
            state["gap_findings"] = AgentWorkspace._run_gaps(state)

            state["logs"].append("Literature Review Agent: synthesizing outline...")
            state["literature_review"] = AgentWorkspace._run_reviewer_writer(state)

            state["logs"].append("Completed synthesis pipeline successfully.")
            return state

    @staticmethod
    def _excerpts(state):
        from app.services.chunker import ChunkerService
        from app.services.rag import rank_chunks

        parts = ["Source excerpts · No AI synthesis was available."]
        for pid in state["paper_ids"]:
            doc = mongo_db["parsed_papers"].find_one({"paper_id": pid})
            chunks = ChunkerService.chunk_paper(doc)
            matches = rank_chunks(chunks, state["target_topic"]) or chunks
            parts.append("## " + doc["metadata"]["title"])
            for source in matches[
                : {"Short": 1, "Academic": 2, "Detailed": 4}.get(state["style"], 2)
            ]:
                parts.append(f"**Page {source['page_number']}**\n\n{source['text']}")
        state["literature_review"] = "\n\n".join(parts)
        state["logs"] = ["Collected passages from the selected papers."]
        return state

    @staticmethod
    def _run_reader(state: AgentState) -> dict[str, Any]:
        """Agent 1: Extracts primary claims and high level results."""
        papers_context = ""
        for pid, txt in state["paper_texts"].items():
            papers_context += f"Paper ID: {pid}\n{txt}\n\n"

        prompt = f"""
        You are the Paper Reader Agent. Identify the central findings, thesis statements, and key contributions.
        Topic focus: {state["target_topic"]}
        
        Papers:
        {papers_context}
        
        Provide your summary in JSON format:
        {{
           "findings": [
              {{"paper_id": "id", "thesis": "thesis", "main_contributions": "text"}}
           ]
        }}
        """
        try:
            res = LLMService.generate_text(prompt, response_format="json")
            return json.loads(res)
        except (ValueError, TypeError):
            return {"findings": []}

    @staticmethod
    def _run_methodology(state: AgentState) -> dict[str, Any]:
        """Agent 2: Analyzes algorithms, math formulations, and systems designs."""
        papers_context = ""
        for pid, txt in state["paper_texts"].items():
            papers_context += f"Paper ID: {pid}\n{txt}\n\n"

        prompt = f"""
        You are the Methodology Analyst Agent. Identify structural methodologies, frameworks, neural architectures, or systems logic.
        Topic focus: {state["target_topic"]}

        Papers:
        {papers_context}

        Provide your summary in JSON format:
        {{
           "methods": [
              {{"paper_id": "id", "approach": "description of approach", "algorithms": "names of algos/networks"}}
           ]
        }}
        """
        try:
            res = LLMService.generate_text(prompt, response_format="json")
            return json.loads(res)
        except (ValueError, TypeError):
            return {"methods": []}

    @staticmethod
    def _run_datasets(state: AgentState) -> dict[str, Any]:
        """Agent 3: Identifies training databases and metrics used for evaluation."""
        papers_context = ""
        for pid, txt in state["paper_texts"].items():
            papers_context += f"Paper ID: {pid}\n{txt}\n\n"

        prompt = f"""
        You are the Dataset Expert Agent. Identify which datasets, models, parameters, splits, and metrics were evaluated.
        Topic focus: {state["target_topic"]}

        Papers:
        {papers_context}

        Provide your summary in JSON format:
        {{
           "datasets": [
              {{"paper_id": "id", "dataset_names": "names", "metrics_used": "metrics", "scores_reported": "scores"}}
           ]
        }}
        """
        try:
            res = LLMService.generate_text(prompt, response_format="json")
            return json.loads(res)
        except (ValueError, TypeError):
            return {"datasets": []}

    @staticmethod
    def _run_critique(state: AgentState) -> dict[str, Any]:
        """Agent 4: Identifies flaws, sample sizes issues, and bias limits."""
        papers_context = ""
        for pid, txt in state["paper_texts"].items():
            papers_context += f"Paper ID: {pid}\n{txt}\n\n"

        prompt = f"""
        You are the Critique Agent. Identify core weaknesses, biases, limitations, sample size issues, or gaps in claims.
        Topic focus: {state["target_topic"]}

        Papers:
        {papers_context}

        Provide your summary in JSON format:
        {{
           "critiques": [
              {{"paper_id": "id", "strengths": "strengths", "weaknesses": "weaknesses", "biases_or_limits": "limits"}}
           ]
        }}
        """
        try:
            res = LLMService.generate_text(prompt, response_format="json")
            return json.loads(res)
        except (ValueError, TypeError):
            return {"critiques": []}

    @staticmethod
    def _run_gaps(state: AgentState) -> dict[str, Any]:
        """Agent 5: Synthesizes across all documents to identify missing niches."""
        prompt = f"""
        You are the Research Gap Agent. Look at these summaries and find where they contradict or leave fields underexplored.
        Topic focus: {state["target_topic"]}

        Reader findings: {json.dumps(state["paper_findings"])}
        Methodology: {json.dumps(state["methodology_findings"])}
        Datasets: {json.dumps(state["dataset_findings"])}
        Critique: {json.dumps(state["critique_findings"])}

        Provide your summary in JSON format:
        {{
           "unexplored_areas": ["area 1", "area 2"],
           "conflicting_claims": ["claim 1 vs claim 2"],
           "actionable_ideas": ["research proposal 1"]
        }}
        """
        try:
            res = LLMService.generate_text(prompt, response_format="json")
            return json.loads(res)
        except (ValueError, TypeError):
            return {
                "unexplored_areas": [],
                "conflicting_claims": [],
                "actionable_ideas": [],
            }

    @staticmethod
    def _run_reviewer_writer(state: AgentState) -> str:
        """Agent 6: Literature Review Agent. Merges everything into a academic markdown report."""
        prompt = f"""
        You are the Literature Review Agent. Compile a comprehensive academic review paper on the topic: '{state["target_topic"]}'
        Requested length and style: {state["style"]}. Use only evidence from the inputs.
        Source excerpts: {json.dumps(state["paper_texts"])}
        Merge information from the specialized agents and output a clean academic-styled review in Markdown.
        
        Write details using the following sections:
        # Literature Review: {state["target_topic"]}
        
        ## 1. Introduction
        (Synthesize introduction and significance)
        
        ## 2. Related Work & Core Findings
        (Summarize main theories, thesis arguments, contributions)
        
        ## 3. Methodology Comparison
        (Compare model layouts, pipeline designs, algorithms, architectures)
        
        ## 4. Evaluation Benchmarks & Metrics
        (Detail which datasets, metrics, and experimental scores were achieved)
        
        ## 5. Detected Research Gaps & Controversies
        (Discuss unexplored areas, conflicts in claims, sample size/dataset limitations)
        
        ## 6. Future Directions & Actionable Ideas
        (Propose pathways, ideas, and actionable experimental outlines)
        
        ## 7. Conclusion
        (Wrap up review summary)

        Input Findings:
        - Reader: {json.dumps(state["paper_findings"])}
        - Methods: {json.dumps(state["methodology_findings"])}
        - Datasets: {json.dumps(state["dataset_findings"])}
        - Critique: {json.dumps(state["critique_findings"])}
        - Gaps: {json.dumps(state["gap_findings"])}
        """
        system_instruction = (
            "You are an academic writer. Output a publication-grade markdown document."
        )
        return LLMService.generate_text(prompt, system_instruction=system_instruction)
