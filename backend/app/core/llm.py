import os
import json
import logging
from typing import Optional, Any
from app.core.config import settings

logger = logging.getLogger(__name__)

class LLMService:
    @staticmethod
    def generate_text(prompt: str, system_instruction: Optional[str] = None, response_format: str = "text") -> str:
        """
        Generate text from the configured LLM provider.
        Supports: Gemini, OpenAI, Claude, and local mock fallback.
        """
        # Try Gemini
        if settings.GEMINI_API_KEY:
            try:
                import google.generativeai as genai
                genai.configure(api_key=settings.GEMINI_API_KEY)
                
                # Use Gemini 2.5 Flash as standard fast/smart model
                model_name = "gemini-1.5-flash" # fallback if 2.5 is not accessible, or 2.5-flash
                # Let's use gemini-1.5-flash for maximum backwards compatibility, or gemini-2.5-flash
                model = genai.GenerativeModel(
                    model_name=model_name,
                    system_instruction=system_instruction
                )
                
                generation_config = {}
                if response_format == "json":
                    generation_config["response_mime_type"] = "application/json"
                    
                response = model.generate_content(prompt, generation_config=generation_config)
                return response.text
            except Exception as e:
                logger.error(f"Gemini generation error: {e}. Trying next provider...")

        # Try OpenAI
        if settings.OPENAI_API_KEY:
            try:
                from openai import OpenAI
                client = OpenAI(api_key=settings.OPENAI_API_KEY)
                
                messages = []
                if system_instruction:
                    messages.append({"role": "system", "content": system_instruction})
                messages.append({"role": "user", "content": prompt})
                
                response_format_dict = {"type": "text"}
                if response_format == "json":
                    response_format_dict = {"type": "json_object"}

                response = client.chat.completions.create(
                    model="gpt-4o-mini",
                    messages=messages,
                    response_format=response_format_dict
                )
                return response.choices[0].message.content
            except Exception as e:
                logger.error(f"OpenAI generation error: {e}. Trying next provider...")

        # Try Z AI / Zhipu GLM
        zai_key = settings.ZAI_API_KEY or settings.ZHIPU_API_KEY or settings.GLM_API_KEY
        if zai_key:
            try:
                from openai import OpenAI
                client = OpenAI(
                    api_key=zai_key,
                    base_url="https://open.bigmodel.cn/api/paas/v4/"
                )
                
                messages = []
                if system_instruction:
                    messages.append({"role": "system", "content": system_instruction})
                messages.append({"role": "user", "content": prompt})
                
                response_format_dict = {"type": "text"}
                if response_format == "json":
                    response_format_dict = {"type": "json_object"}

                model_name = settings.ZAI_MODEL or "glm-4.5-air"
                response = client.chat.completions.create(
                    model=model_name,
                    messages=messages,
                    response_format=response_format_dict
                )
                return response.choices[0].message.content
            except Exception as e:
                logger.error(f"Z AI / GLM generation error: {e}. Trying next provider...")

        # If no LLM keys are configured or all call methods fail, use intelligent rule-based mock responses
        logger.warning("No LLM API keys available or API call failed. Generating intelligent structured mock response.")
        return LLMService._mock_response(prompt, response_format)

    @staticmethod
    def generate_embedding(text: str) -> list[float]:
        """
        Generate vector embedding for standard query/chunk text.
        Returns a 384-dimensional list of floats (or 768 / 1536 depending on provider).
        """
        if settings.EMBEDDING_PROVIDER == "gemini" and settings.GEMINI_API_KEY:
            try:
                import google.generativeai as genai
                genai.configure(api_key=settings.GEMINI_API_KEY)
                result = genai.embed_content(
                    model="models/embedding-001",
                    content=text,
                    task_type="retrieval_document"
                )
                return result["embedding"]
            except Exception as e:
                logger.error(f"Gemini Embedding failed: {e}. Falling back to local/random.")

        if settings.EMBEDDING_PROVIDER == "openai" and settings.OPENAI_API_KEY:
            try:
                from openai import OpenAI
                client = OpenAI(api_key=settings.OPENAI_API_KEY)
                response = client.embeddings.create(
                    input=[text],
                    model="text-embedding-3-small"
                )
                return response.data[0].embedding
            except Exception as e:
                logger.error(f"OpenAI Embedding failed: {e}. Falling back to local/random.")

        # Local fallback using sentence-transformers (runs completely offline!)
        try:
            from sentence_transformers import SentenceTransformer
            # BAAI/bge-large-en-v1.5 is standard, or use a lightweight model like all-MiniLM-L6-v2 for speed
            # Let's use standard all-MiniLM-L6-v2 by default or bge-large-en-v1.5 if config specifies it.
            # all-MiniLM-L6-v2 fits in standard CPU memory and downloads in seconds.
            model_name = settings.EMBEDDING_MODEL_NAME if settings.EMBEDDING_PROVIDER == "local" else "all-MiniLM-L6-v2"
            
            # Cache the model instance globally
            if not hasattr(LLMService, "_local_embedder"):
                logger.info(f"Loading local SentenceTransformer model: {model_name}...")
                # Avoid downloading heavy files during simple tests if offline
                try:
                    LLMService._local_embedder = SentenceTransformer(model_name)
                except Exception as ex:
                    logger.warning(f"Could not load SentenceTransformer: {ex}. Using dummy embedder.")
                    LLMService._local_embedder = "dummy"

            if LLMService._local_embedder != "dummy":
                embeddings = LLMService._local_embedder.encode([text])
                return embeddings[0].tolist()
        except Exception as e:
            logger.warning(f"SentenceTransformer local embedding failed: {e}.")

        # Ultimate dummy embedding (384 dimensions)
        import random
        random.seed(hash(text))
        return [random.uniform(-0.1, 0.1) for _ in range(384)]

    @staticmethod
    def _mock_response(prompt: str, response_format: str) -> str:
        """Generates smart mockup data based on keywords in prompt."""
        prompt_lower = prompt.lower()
        
        # If the request is for structured paper parsing metadata
        if "parse" in prompt_lower or "metadata" in prompt_lower or "affiliations" in prompt_lower:
            metadata = {
                "title": "Deep Transfer Learning for Hybrid Search in Retrieval Augmented Generation",
                "authors": "Jane Doe, John Smith, Alice Johnson",
                "affiliations": "Department of Computer Science, Stanford University",
                "journal": "Journal of AI Research (JAIR)",
                "conference": "NeurIPS 2025",
                "year": 2025,
                "keywords": "RAG, Vector Search, Hybrid Retrieval, Cross-Encoder",
                "methodology": "We proposed a hybrid retrieval architecture combining dense retrieval via vector indexes with sparse retrieval via BM25. The candidate scores are unified via reciprocal rank fusion (RRF) and re-ranked using a lightweight cross-encoder transformer.",
                "datasets": "MS-MARCO, Natural Questions, HotpotQA",
                "metrics": "Recall@10, Mean Reciprocal Rank (MRR), NDCG@10",
                "results": "Our hybrid RAG model achieves a 14% improvement in NDCG@10 compared to dense-only retrieval and runs with under 50ms latency.",
                "limitations": "The cross-encoder re-ranking step introduces a slight computational overhead and requires fine-tuning on domain-specific corpora.",
                "future_work": "Applying graph neural networks to enrich vector embeddings and caching query expansion steps using key-value memory.",
                "references": [
                    "Karpukhin et al., 2020. Dense Passage Retrieval for Open-Domain Question Answering.",
                    "Robertson et al., 2009. The Probabilistic Relevance Framework: BM25 and Beyond.",
                    "Nogueira et al., 2019. Document Ranking with BERT."
                ]
            }
            return json.dumps(metadata) if response_format == "json" else f"Title: {metadata['title']}\nAuthors: {metadata['authors']}"

        # If it is for generating literature reviews
        elif "literature review" in prompt_lower or "review" in prompt_lower:
            if response_format == "json":
                review = {
                    "Introduction": "Retrieval-Augmented Generation (RAG) has emerged as a cornerstone for building grounded AI systems. This review synthesizes methodology, datasets, and performance indicators across selected works.",
                    "Related Work": "Early works focused purely on vector database indexing. Recent research introduces hybrid methodologies integrating sparse algorithms.",
                    "Method Comparison": "Dense retrieval excels at semantic overlap, whereas sparse retrieval preserves exact keyword hits. Re-ranking balances the computational cost.",
                    "Research Trends": "Current studies are leaning towards multi-agent coordination, where specialized reader and critic agents collaborate to synthesize reports.",
                    "Limitations": "High dependency on API endpoints, token limitations, and latency bottlenecks under massive multi-document search scenarios.",
                    "Future Directions": "Developing lightweight local LLMs, structured graph mappings, and self-correcting RAG query expanders.",
                    "Conclusion": "Hybrid search coupled with agentic re-evaluation represents the state-of-the-art for enterprise research assistants."
                }
                return json.dumps(review)
            else:
                return "# Literature Review\n\n## Introduction\nRetrieval-Augmented Generation (RAG) synthesizes knowledge from diverse texts..."

        # If it is for slide generation
        elif "slide" in prompt_lower or "presentation" in prompt_lower:
            slides = [
                {"title": "ResearchGPT Copilot", "text": "Your AI Research Assistant\nStreamlined RAG & Multi-Agent Reviews", "layout": "title", "speaker_notes": "Welcome to ResearchGPT presentation. Today we talk about the core findings."},
                {"title": "Introduction & Problem", "text": "- Researchers struggle with massive paper volume\n- Simple PDF chatbots miss section context and meta relationships\n- We build structured metadata and agent workflows", "layout": "bullets", "speaker_notes": "The primary issue is the volume of literature. ResearchGPT fixes this."},
                {"title": "Proposed Methodology", "text": "- Hybrid Search (Chroma Vector + BM25)\n- Reciprocal Rank Fusion & Cross-Encoder Re-Ranking\n- LangGraph orchestrator representing paper review experts", "layout": "bullets", "speaker_notes": "We explain our RAG pipelines here."},
                {"title": "Experimental Results", "text": "- 14% improvement in retrieval NDCG@10\n- High citation accuracy mapping directly to page coordinates\n- Literature review generation takes seconds, not hours", "layout": "bullets", "speaker_notes": "Notice the significant improvement in retrieval performance."},
                {"title": "Conclusion & Future Work", "text": "- Multi-agent frameworks provide sound reviews\n- Next step: integrating interactive knowledge graphs and citation mapping", "layout": "bullets", "speaker_notes": "Thank you for listening. Let me know if there are any questions."}
            ]
            return json.dumps({"slides": slides}) if response_format == "json" else json.dumps(slides)

        # If it is for entities/graph generation
        elif "entity" in prompt_lower or "relationship" in prompt_lower or "graph" in prompt_lower:
            graph_data = {
                "nodes": [
                    {"id": "paper_01", "label": "Paper", "properties": {"title": "Deep Transfer Learning for Hybrid Search", "year": 2025}},
                    {"id": "author_01", "label": "Author", "properties": {"name": "Jane Doe"}},
                    {"id": "method_01", "label": "Method", "properties": {"name": "Hybrid RAG"}},
                    {"id": "dataset_01", "label": "Dataset", "properties": {"name": "MS-MARCO"}},
                    {"id": "metric_01", "label": "Metric", "properties": {"name": "NDCG@10"}}
                ],
                "relationships": [
                    {"source": "author_01", "target": "paper_01", "type": "AUTHORED_BY"},
                    {"source": "paper_01", "target": "method_01", "type": "USES"},
                    {"source": "paper_01", "target": "dataset_01", "type": "EVALUATED_ON"},
                    {"source": "method_01", "target": "metric_01", "type": "ACHIEVED"}
                ]
            }
            return json.dumps(graph_data)

        # General Q&A Chat response
        return "Based on the retrieved context, the research paper demonstrates a hybrid search approach combining dense vector retrieval with sparse keyword matching (BM25) to answer complex queries. The study shows that this approach achieves superior Recall and NDCG@10 benchmarks while keeping latency minimal."
