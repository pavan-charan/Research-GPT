import logging
from typing import Any

logger = logging.getLogger(__name__)


class ChunkerService:
    @staticmethod
    def chunk_paper(
        parsed_paper: dict[str, Any], chunk_size: int = 1000, chunk_overlap: int = 200
    ) -> list[dict[str, Any]]:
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
                chunks.append(
                    {
                        "chunk_id": f"{paper_id}_c{chunk_idx}",
                        "paper_id": paper_id,
                        "text": p_chunk,
                        "section": current_section,
                        "page_number": page_num,
                        "chunk_index": chunk_idx,
                    }
                )
                chunk_idx += 1

        logger.info(f"Generated {len(chunks)} chunks for paper {paper_id}")
        return chunks

    @staticmethod
    def _split_text(text: str, chunk_size: int, chunk_overlap: int) -> list[str]:
        """Use bounded windows, preferring word boundaries and retaining short pages."""
        if chunk_size < 1 or not 0 <= chunk_overlap < chunk_size:
            raise ValueError("Overlap must be nonnegative and smaller than the window.")
        start = 0
        chunks = []
        while start < len(text):
            end = start + chunk_size
            if end < len(text):
                cutoff = start + max(chunk_overlap + 1, chunk_size * 3 // 4)
                boundary = max(
                    text.rfind(" ", cutoff, end), text.rfind("\n", cutoff, end)
                )
                if boundary > start:
                    end = boundary
            chunk = text[start:end].strip()
            if chunk:
                chunks.append(chunk)
            if end >= len(text):
                break
            start = end - chunk_overlap
        return chunks
