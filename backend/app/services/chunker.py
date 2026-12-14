from dataclasses import dataclass
from typing import List

from langchain_text_splitters import RecursiveCharacterTextSplitter

from app.services.pdf_processor import ExtractedPage


@dataclass
class DocumentChunk:
    user_id: str
    document_id: str
    document_name: str
    page_number: int
    chunk_index: int
    text: str
    char_start: int
    char_end: int
    ocr_used: bool = False


def chunk_extracted_pages(
    *,
    user_id: str,
    document_id: str,
    document_name: str,
    pages: List[ExtractedPage],
    chunk_size: int = 900,
    chunk_overlap: int = 150,
) -> List[DocumentChunk]:
    """Split extracted PDF pages into sentence-aware overlapping chunks preserving page numbers."""
    if chunk_size < 100:
        raise ValueError("chunk_size must be at least 100 characters.")
    if chunk_overlap < 0 or chunk_overlap >= chunk_size:
        raise ValueError("chunk_overlap must be >= 0 and smaller than chunk_size.")

    splitter = RecursiveCharacterTextSplitter(
        chunk_size=chunk_size,
        chunk_overlap=chunk_overlap,
        separators=[
            r"\n\n+",
            r"\n",
            r"(?<=[.!?])\s+",
            r"(?<=[;:])\s+",
            r"\s+",
            "",
        ],
        is_separator_regex=True,
        strip_whitespace=True,
    )

    chunks: List[DocumentChunk] = []
    running_index = 0

    for page in pages:
        cleaned_page = page.text.strip()
        if not cleaned_page:
            continue

        split_texts = splitter.split_text(cleaned_page)
        cursor = 0
        for piece in split_texts:
            piece = piece.strip()
            if not piece:
                continue
            found_at = cleaned_page.find(piece[:40], max(0, cursor - chunk_overlap))
            start = found_at if found_at != -1 else cursor
            end = start + len(piece)
            cursor = end

            chunks.append(
                DocumentChunk(
                    user_id=user_id,
                    document_id=document_id,
                    document_name=document_name,
                    page_number=page.page_number,
                    chunk_index=running_index,
                    text=piece,
                    char_start=start,
                    char_end=end,
                    ocr_used=page.ocr_used,
                )
            )
            running_index += 1

    return chunks
