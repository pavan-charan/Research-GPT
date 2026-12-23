import json
import logging
import re
from pathlib import Path
from typing import Any

from app.core.llm import GenerationUnavailable, LLMService
from app.db.mongo import mongo_db

logger = logging.getLogger(__name__)


class ParserService:
    @staticmethod
    def parse_file(
        file_path: str, paper_id: str, filename: str | None = None
    ) -> dict[str, Any]:
        """
        Parses a file (PDF, DOCX, TXT) and returns structured paper content.
        Stores the detailed parsed document in MongoDB.
        """
        path = Path(file_path)
        ext = path.suffix.lower()
        raw_text = ""
        pages_content = []

        logger.info(f"Parsing file {file_path} of extension {ext} for paper {paper_id}")

        if ext == ".pdf":
            pages_content = ParserService._parse_pdf(file_path)
            raw_text = "\n\n".join([page["text"] for page in pages_content])
        elif ext == ".docx":
            pages_content = ParserService._parse_docx(file_path)
            raw_text = "\n\n".join([page["text"] for page in pages_content])
        elif ext == ".txt":
            pages_content = ParserService._parse_txt(file_path)
            raw_text = "\n\n".join([page["text"] for page in pages_content])
        else:
            raise ValueError(f"Unsupported file type: {ext}")

        if "\x00" in raw_text or len(raw_text.encode()) > 4_000_000:
            raise ValueError("Invalid or oversized text.")
        if not raw_text.strip():
            raise ValueError("The document appears to be empty or unparseable.")

        # Outline and Section detection
        sections = ParserService._detect_sections(pages_content)

        # Extract structured metadata via LLM
        # Use first 2 pages and last page for metadata extraction to fit context limits efficiently
        metadata_sample = ""
        if len(pages_content) > 0:
            metadata_sample += (
                f"--- START OF PAPER ---\n{pages_content[0]['text'][:3000]}\n"
            )
        if len(pages_content) > 1:
            metadata_sample += f"--- PAGE 2 ---\n{pages_content[1]['text'][:2000]}\n"
        if len(pages_content) > 2:
            metadata_sample += (
                f"--- END OF PAPER ---\n{pages_content[-1]['text'][:2000]}\n"
            )

        prompt = f"""
        Analyze the following research paper text sample and extract the structured metadata in JSON format.
        Return ONLY valid JSON.
        
        Fields to extract:
        - title: String (The official title of the paper)
        - authors: String (List of author names, comma-separated)
        - affiliations: String (Author department/university affiliations)
        - journal: String (Journal name, or null)
        - doi: String (DOI, or null)
        - conference: String (Conference name, or null)
        - year: Integer (Publication year, or null)
        - keywords: String (Comma-separated keywords)
        - methodology: String (Brief summary of technical methodology)
        - datasets: String (Datasets used/evaluated on)
        - metrics: String (Metrics reported)
        - results: String (Main findings/results)
        - limitations: String (Limitations confessed by the authors)
        - future_work: String (Future directions suggested)
        - references: List of Strings (Up to 10 references cited in the paper)
        
        Text Sample:
        {metadata_sample}
        """

        metadata = {}
        try:
            response = LLMService.generate_text(
                prompt=prompt,
                system_instruction="You are an expert academic metadata extractor. Output valid JSON matching the requested schema.",
                response_format="json",
            )
            metadata = json.loads(response)
            if not isinstance(metadata, dict):
                metadata = {}
        except (ValueError, TypeError, GenerationUnavailable):
            metadata = {}

        # Derive missing fields from the document, never from example research.
        for key in (
            "title",
            "authors",
            "keywords",
            "journal",
            "methodology",
            "datasets",
            "metrics",
            "doi",
            "results",
            "limitations",
        ):
            value = metadata.get(key)
            if isinstance(value, list):
                value = ", ".join(str(x) for x in value)
            metadata[key] = value.strip() if isinstance(value, str) else ""
        head = raw_text.strip().splitlines()[0].strip().lstrip("# ")
        filename_title = Path(filename or path.name).stem.replace("_", " ")
        metadata["title"] = (
            metadata["title"] or (head if 1 < len(head) <= 160 else filename_title)
        )[:512]
        metadata["journal"] = metadata["journal"][:255] or None
        metadata["doi"] = metadata["doi"][:100] or None
        for key, label in (
            ("keywords", "key ?words?"),
            ("authors", "authors?"),
            ("year", "year"),
            ("datasets", "datasets?"),
        ):
            match = re.search(rf"(?im)^{label}\s*:\s*(.+)$", raw_text[:3000])
            if match and not metadata.get(key):
                metadata[key] = match.group(1).strip()
        year = str(metadata.get("year", "")).strip()
        metadata["year"] = int(year) if re.fullmatch(r"[12][0-9]{3}", year) else None
        for section in sections:
            key = section["name"].lower()
            if key == "methods":
                key = "methodology"
            if key in ("methodology", "results", "limitations") and not metadata.get(
                key
            ):
                metadata[key] = section["text"][:1000]

        # Structure document for MongoDB
        mongo_doc = {
            "_id": paper_id,
            "paper_id": paper_id,
            "raw_text": raw_text,
            "pages": pages_content,
            "sections": sections,
            "metadata": metadata,
        }

        # Store in Mongo
        mongo_db["parsed_papers"].insert_one(mongo_doc)
        logger.info(f"Stored parsed paper {paper_id} in MongoDB.")

        return {
            "title": metadata.get("title") or path.stem.replace("_", " ").title(),
            "authors": metadata.get("authors") or None,
            "year": metadata.get("year"),
            "journal": metadata.get("journal"),
            "conference": metadata.get("conference"),
            "doi": metadata.get("doi"),
            "metadata": metadata,
        }

    @staticmethod
    def _parse_pdf(file_path: str) -> list[dict[str, Any]]:
        pages = []
        try:
            import pymupdf as fitz

            with fitz.open(file_path) as doc:
                if not doc.is_pdf or doc.needs_pass:
                    raise ValueError("Expected an unlocked PDF.")
                for page_num, page in enumerate(doc, 1):
                    pages.append({"page_number": page_num, "text": page.get_text()})
        except ImportError:
            logger.warning("PyMuPDF (fitz) not found. Trying pdfplumber...")
            try:
                import pdfplumber

                with pdfplumber.open(file_path) as pdf:
                    for i, page in enumerate(pdf.pages):
                        pages.append(
                            {"page_number": i + 1, "text": page.extract_text() or ""}
                        )
            except Exception as e:
                logger.error(f"Failed to parse PDF with pdfplumber: {e}")
                raise
        return pages

    @staticmethod
    def _parse_docx(file_path: str) -> list[dict[str, Any]]:
        pages = []
        try:
            import docx

            doc = docx.Document(file_path)
            # docx does not natively store pages; we split by paragraph count or approximate text blocks
            full_text = "\n".join([p.text for p in doc.paragraphs])
            # Approximate a page as ~2000 characters
            chars_per_page = 2000
            chunks = [
                full_text[i : i + chars_per_page]
                for i in range(0, len(full_text), chars_per_page)
            ]
            for idx, chunk in enumerate(chunks):
                pages.append({"page_number": idx + 1, "text": chunk})
        except Exception as e:
            logger.error(f"Failed to parse DOCX: {e}")
            raise
        return pages

    @staticmethod
    def _parse_txt(file_path: str) -> list[dict[str, Any]]:
        pages = []
        try:
            with open(file_path, encoding="utf-8-sig") as f:
                full_text = f.read()
            chars_per_page = 2000
            chunks = [
                full_text[i : i + chars_per_page]
                for i in range(0, len(full_text), chars_per_page)
            ]
            for idx, chunk in enumerate(chunks):
                pages.append({"page_number": idx + 1, "text": chunk})
        except Exception as e:
            logger.error(f"Failed to parse TXT: {e}")
            raise
        return pages

    @staticmethod
    def _detect_sections(pages: list[dict[str, Any]]) -> list[dict[str, Any]]:
        """Splits full paper text into rough sections based on header matches."""
        sections = []
        current_section = "Overview"
        current_text = []
        current_page = 1

        import re

        # Common headings
        heading_patterns = [
            r"^(?:I|II|III|IV|V|VI|VII|VIII|IX|X)?\.?\s*(ABSTRACT|INTRODUCTION|RELATED\s+WORK|METHODOLOGY|METHODS|PROPOSED\s+METHOD|EXPERIMENTS|EXPERIMENTAL\s+SETUP|RESULTS|DISCUSSION|LIMITATIONS|FUTURE\s+WORK|CONCLUSION|ACKNOWLEDGEMENTS|REFERENCES)\b",
            r"^\d+\s+(ABSTRACT|INTRODUCTION|RELATED\s+WORK|METHODOLOGY|METHODS|PROPOSED\s+METHOD|EXPERIMENTS|EXPERIMENTAL\s+SETUP|RESULTS|DISCUSSION|LIMITATIONS|FUTURE\s+WORK|CONCLUSION|ACKNOWLEDGEMENTS|REFERENCES)\b",
        ]

        for page in pages:
            lines = page["text"].split("\n")
            for line in lines:
                cleaned = line.strip()
                if not cleaned:
                    continue

                # Check if it matches a heading
                is_heading = False
                matched_header = ""
                for pattern in heading_patterns:
                    match = re.match(pattern, cleaned, re.IGNORECASE)
                    if match:
                        is_heading = True
                        matched_header = match.group(1).title()
                        break

                if is_heading:
                    # Save previous section
                    if current_text:
                        sections.append(
                            {
                                "name": current_section,
                                "text": "\n".join(current_text),
                                "start_page": current_page,
                            }
                        )
                    current_section = matched_header
                    current_text = [cleaned]
                    current_page = page["page_number"]
                else:
                    current_text.append(cleaned)

        # Append last section
        if current_text:
            sections.append(
                {
                    "name": current_section,
                    "text": "\n".join(current_text),
                    "start_page": current_page,
                }
            )

        return sections
