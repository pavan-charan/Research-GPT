import re
import logging
from typing import List, Dict, Any

logger = logging.getLogger(__name__)

class ChunkerService:
    @staticmethod
    def chunk_paper(parsed_paper: Dict[str, Any], chunk_size: int = 1000, chunk_overlap: int = 200) -> List[Dict[str, Any]]:
        """
        Splits a parsed paper's page text into smaller, overlapping chunks.
        Attaches metadata: paper_id, section, page_number, chunk_index.
        """
        paper_id = parsed_paper["paper_id"]
        pages = parsed_paper.get("pages", [])
        sections = parsed_paper.get("sections", [])
        
        chunks = []
        chunk_idx = 0

        # Build page-to-section mapper for fast section retrieval
        # Maps page -> Section Name
        page_sections = {}
        for s in sorted(sections, key=lambda x: x.get("start_page", 1)):
            page_sections[s.get("start_page", 1)] = s.get("name", "Body")

        current_section = "Abstract"

        for page in pages:
            page_num = page["page_number"]
            # Update current section if page maps to a new section start
            if page_num in page_sections:
                current_section = page_sections[page_num]

            text = page["text"]
            # Perform clean sliding window chunking on page text
            page_chunks = ChunkerService._split_text(text, chunk_size, chunk_overlap)
            
            for p_chunk in page_chunks:
                chunks.append({
                    "chunk_id": f"{paper_id}_c{chunk_idx}",
                    "paper_id": paper_id,
                    "text": p_chunk,
                    "section": current_section,
                    "page_number": page_num,
                    "chunk_index": chunk_idx
                })
                chunk_idx += 1

        logger.info(f"Generated {len(chunks)} chunks for paper {paper_id}")
        return chunks

    @staticmethod
    def _split_text(text: str, chunk_size: int, chunk_overlap: int) -> List[str]:
        """Recursive character splitting proxy using sliding window over paragraphs/sentences."""
        paragraphs = text.split("\n\n")
        chunks = []
        current_chunk = []
        current_length = 0

        for paragraph in paragraphs:
            para = paragraph.strip()
            if not para:
                continue
            
            # If paragraph itself is too large, split it by sentence
            if len(para) > chunk_size:
                sentences = re.split(r'(?<=[.!?])\s+', para)
                for sentence in sentences:
                    sent = sentence.strip()
                    if current_length + len(sent) > chunk_size:
                        if current_chunk:
                            chunks.append(" ".join(current_chunk))
                        # Reset with overlap
                        # Find previous sentence/words for overlap
                        overlap_tokens = []
                        if current_chunk:
                            last_words = current_chunk[-1].split()
                            overlap_tokens = last_words[-min(len(last_words), 30):]
                        current_chunk = [" ".join(overlap_tokens), sent] if overlap_tokens else [sent]
                        current_length = sum(len(x) for x in current_chunk)
                    else:
                        current_chunk.append(sent)
                        current_length += len(sent) + 1
            else:
                if current_length + len(para) > chunk_size:
                    if current_chunk:
                        chunks.append("\n\n".join(current_chunk))
                    # Reset with overlap
                    overlap_paras = []
                    if current_chunk:
                        # Grab the last item to act as overlap
                        overlap_paras = [current_chunk[-1][-chunk_overlap:]]
                    current_chunk = overlap_paras + [para]
                    current_length = sum(len(x) for x in current_chunk)
                else:
                    current_chunk.append(para)
                    current_length += len(para) + 2

        if current_chunk:
            chunks.append("\n\n".join(current_chunk))

        # Filter out extremely small chunks
        return [c.strip() for c in chunks if len(c.strip()) > 50]
