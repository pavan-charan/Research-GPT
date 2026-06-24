import logging
from typing import List, Dict, Any, Tuple
from app.db.chroma import chroma_client
from app.core.llm import LLMService

logger = logging.getLogger(__name__)

class EmbedderService:
    @staticmethod
    def get_or_create_collection(project_id: str):
        """Creates or retrieves a ChromaDB collection specific to the project."""
        collection_name = f"project_{project_id.replace('-', '_')}"
        # ChromaDB requires name lengths 3-63, alphanumeric, underscores/hyphens.
        # Ensure name conforms
        try:
            return chroma_client.get_or_create_collection(name=collection_name)
        except Exception as e:
            logger.error(f"Error creating Chroma DB collection {collection_name}: {e}")
            # Fallback to general collection
            return chroma_client.get_or_create_collection(name="researchgpt_general")

    @staticmethod
    def add_chunks_to_vector_db(project_id: str, chunks: List[Dict[str, Any]]):
        """Embeds and uploads a list of paper chunks into ChromaDB."""
        if not chunks:
            return
        
        collection = EmbedderService.get_or_create_collection(project_id)
        
        ids = []
        documents = []
        metadatas = []
        embeddings = []

        logger.info(f"Generating embeddings for {len(chunks)} chunks in project {project_id}...")

        for chunk in chunks:
            text = chunk["text"]
            # Generate embedding
            embedding = LLMService.generate_embedding(text)
            
            ids.append(chunk["chunk_id"])
            documents.append(text)
            embeddings.append(embedding)
            metadatas.append({
                "paper_id": chunk["paper_id"],
                "section": chunk["section"],
                "page_number": chunk["page_number"]
            })

        # Chroma supports batch addition
        # If we have custom embeddings, we pass them
        collection.add(
            ids=ids,
            embeddings=embeddings,
            documents=documents,
            metadatas=metadatas
        )
        logger.info(f"Successfully added {len(chunks)} chunks to collection.")

    @staticmethod
    def vector_search(project_id: str, query: str, limit: int = 10) -> List[Dict[str, Any]]:
        """Queries the vector DB for the closest chunks."""
        collection = EmbedderService.get_or_create_collection(project_id)
        query_embedding = LLMService.generate_embedding(query)
        
        results = collection.query(
            query_embeddings=[query_embedding],
            n_results=limit
        )

        formatted_results = []
        if not results or not results.get("ids") or len(results["ids"][0]) == 0:
            return []

        ids = results["ids"][0]
        documents = results["documents"][0]
        metadatas = results["metadatas"][0]
        distances = results.get("distances", [[]])[0]

        for i in range(len(ids)):
            score = 1.0 - distances[i] if i < len(distances) else 0.8
            formatted_results.append({
                "chunk_id": ids[i],
                "text": documents[i],
                "paper_id": metadatas[i].get("paper_id"),
                "section": metadatas[i].get("section"),
                "page_number": metadatas[i].get("page_number"),
                "score": score
            })

        return formatted_results

    @staticmethod
    def delete_paper_chunks(project_id: str, paper_id: str):
        """Removes all vector index data associated with a paper."""
        try:
            collection = EmbedderService.get_or_create_collection(project_id)
            collection.delete(where={"paper_id": paper_id})
            logger.info(f"Deleted vector chunks for paper {paper_id} in project {project_id}.")
        except Exception as e:
            logger.error(f"Error deleting chunks for {paper_id}: {e}")
