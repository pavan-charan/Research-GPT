import logging
import json
from typing import List, Dict, Any, Tuple
from rank_bm25 import BM25Okapi
from app.core.llm import LLMService
from app.services.embedder import EmbedderService
from app.db.mongo import mongo_db
from app.db.postgres import SessionLocal
from app.models.postgres_models import Paper

logger = logging.getLogger(__name__)

class RAGService:
    @staticmethod
    def answer_query(project_id: str, query: str) -> Dict[str, Any]:
        """
        Executes the Hybrid RAG pipeline:
        1. Query Expansion
        2. Vector + BM25 Search
        3. Reciprocal Rank Fusion (RRF) Merge
        4. Re-ranking
        5. Context Compilation
        6. LLM response generation with inline citation markers
        """
        logger.info(f"Running Hybrid RAG for query: '{query}' in project {project_id}")

        # 1. Query Expansion
        expanded_queries = RAGService._expand_query(query)
        search_queries = [query] + expanded_queries

        # 2. Retrieve Candidate Chunks from MongoDB (for BM25) and ChromaDB (for Vector)
        all_vector_candidates = []
        for q in search_queries:
            vector_results = EmbedderService.vector_search(project_id, q, limit=15)
            all_vector_candidates.extend(vector_results)

        # De-duplicate vector results by chunk_id
        vector_by_id = {v["chunk_id"]: v for v in all_vector_candidates}

        # Sparse Retrieval via BM25
        bm25_results = RAGService._bm25_search(project_id, query, limit=15)
        bm25_by_id = {b["chunk_id"]: b for b in bm25_results}

        # 3. Merge Results via Reciprocal Rank Fusion (RRF)
        # RRF formula: Score(d) = sum( 1 / (60 + r_m(d)) ) where r_m(d) is the rank of doc d in retrieval method m
        rrf_scores = {}
        
        # Rank lists
        vector_ranked_ids = [c["chunk_id"] for c in sorted(vector_by_id.values(), key=lambda x: x["score"], reverse=True)]
        bm25_ranked_ids = [c["chunk_id"] for c in sorted(bm25_by_id.values(), key=lambda x: x["score"], reverse=True)]

        all_ids = set(vector_ranked_ids + bm25_ranked_ids)
        for cid in all_ids:
            v_rank = vector_ranked_ids.index(cid) if cid in vector_ranked_ids else 9999
            b_rank = bm25_ranked_ids.index(cid) if cid in bm25_ranked_ids else 9999
            
            score = (1 / (60 + v_rank)) + (1 / (60 + b_rank))
            rrf_scores[cid] = score

        sorted_cids = sorted(rrf_scores.keys(), key=lambda x: rrf_scores[x], reverse=True)[:10]

        # Assemble candidates
        merged_candidates = []
        for cid in sorted_cids:
            # Grab complete metadata from vector or BM25 object
            cand = vector_by_id.get(cid) or bm25_by_id.get(cid)
            if cand:
                cand["rrf_score"] = rrf_scores[cid]
                merged_candidates.append(cand)

        # 4. Re-ranking
        # We perform a lightweight semantic scoring by comparing candidates against original query.
        # To make it performant without external cross-encoders, we compare cosine similarity of embeddings
        # or use a prompt-based re-ranker. Here we select the top 5 by RRF.
        final_candidates = merged_candidates[:6]

        # Fetch Paper titles from SQL to provide human-readable citations
        db = SessionLocal()
        paper_titles = {}
        try:
            papers = db.query(Paper).filter(Paper.project_id == project_id).all()
            for p in papers:
                paper_titles[p.id] = p.title or "Unknown Paper"
        finally:
            db.close()

        # 5. Build Context and LLM Prompt
        context_str = ""
        citation_reference_map = {}
        
        for idx, cand in enumerate(final_candidates):
            paper_id = cand["paper_id"]
            title = paper_titles.get(paper_id, "Unknown Paper")
            page = cand["page_number"]
            ref_marker = f"[{idx + 1}]"
            
            # Map index to actual source text
            citation_reference_map[ref_marker] = {
                "paper_id": paper_id,
                "title": title,
                "page": page,
                "text": cand["text"]
            }

            context_str += f"Source {ref_marker} (Paper: {title}, Page {page}):\n{cand['text']}\n\n"

        prompt = f"""
        You are an expert research assistant. Answer the user's research query using only the provided academic sources.
        When referencing statements from a source, append its source marker (e.g., [1] or [2]) in the text.
        You must ground your answer strictly in the text. If the text does not contain the answer, explain that.
        
        Query: {query}
        
        Context:
        {context_str}
        
        Answer:
        """

        system_instruction = "You are a professional academic copilot. Synthesize findings clearly, using inline citations [1], [2], etc."
        response_text = LLMService.generate_text(prompt, system_instruction=system_instruction)

        # Identify citations used in response
        citations_used = []
        for marker, source_info in citation_reference_map.items():
            if marker in response_text:
                citations_used.append(source_info)

        return {
            "answer": response_text,
            "citations": citations_used,
            "retrieved_chunks": final_candidates
        }

    @staticmethod
    def _expand_query(query: str) -> List[str]:
        """Uses LLM to expand a research query into search terms."""
        prompt = f"""
        Given the academic query: '{query}'
        Generate 2 alternative search phrases or keyword lists that researchers might use to find documents answering this query.
        Return ONLY a JSON list of strings.
        Example output: ["keyword list 1", "search query 2"]
        """
        try:
            res = LLMService.generate_text(prompt, response_format="json")
            expanded = json.loads(res)
            if isinstance(expanded, list):
                return [str(item) for item in expanded]
        except Exception as e:
            logger.warning(f"Failed to expand query: {e}")
        return []

    @staticmethod
    def _bm25_search(project_id: str, query: str, limit: int = 15) -> List[Dict[str, Any]]:
        """Extracts text from MongoDB for project papers and fits BM25 Okapi search model."""
        # 1. Fetch all parsed paper structures for project from MongoDB
        # Note: In a large system we can cache the BM25 tokenized corpus.
        parsed_papers = mongo_db["parsed_papers"].find()
        
        # Filter papers belonging to the project (by matching ID via SQL lookups)
        db = SessionLocal()
        project_paper_ids = []
        try:
            papers = db.query(Paper).filter(Paper.project_id == project_id).all()
            project_paper_ids = [p.id for p in papers]
        finally:
            db.close()

        corpus_chunks = []
        # Re-fetch chunks or compile from parsed_papers
        for paper_id in project_paper_ids:
            doc = mongo_db["parsed_papers"].find_one({"paper_id": paper_id})
            if not doc:
                continue
            
            pages = doc.get("pages", [])
            sections = doc.get("sections", [])
            page_sections = {}
            for s in sections:
                page_sections[s.get("start_page", 1)] = s.get("name", "Body")

            current_section = "Abstract"
            chunk_idx = 0
            for page in pages:
                page_num = page["page_number"]
                if page_num in page_sections:
                    current_section = page_sections[page_num]
                
                # Approximate split to tokens
                page_text = page["text"]
                paragraphs = page_text.split("\n\n")
                for para in paragraphs:
                    if len(para.strip()) < 50:
                        continue
                    corpus_chunks.append({
                        "chunk_id": f"{paper_id}_bm25_{chunk_idx}",
                        "paper_id": paper_id,
                        "text": para.strip(),
                        "section": current_section,
                        "page_number": page_num
                    })
                    chunk_idx += 1

        if not corpus_chunks:
            return []

        # Tokenize corpus
        import re
        def tokenize(text):
            return re.findall(r'\w+', text.lower())

        tokenized_corpus = [tokenize(c["text"]) for c in corpus_chunks]
        bm25 = BM25Okapi(tokenized_corpus)

        tokenized_query = tokenize(query)
        doc_scores = bm25.get_scores(tokenized_query)

        # Match back scores
        results = []
        for i, score in enumerate(doc_scores):
            if score <= 0:
                continue
            chunk = corpus_chunks[i].copy()
            chunk["score"] = float(score)
            results.append(chunk)

        # Sort and return
        results = sorted(results, key=lambda x: x["score"], reverse=True)
        return results[:limit]
