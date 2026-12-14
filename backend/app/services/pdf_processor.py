from dataclasses import dataclass
import hashlib
import io
from pathlib import Path
import re
from typing import Any, Dict, List, Optional

import pymupdf
from fastapi import HTTPException, status
from PIL import Image
import pytesseract

from app.core.logging_config import get_logger

logger = get_logger(__name__)

_SAFE_FILENAME_RE = re.compile(r"[^A-Za-z0-9._\-\s()]")
_ALLOWED_CONTENT_TYPES = {
    "application/pdf",
    "application/x-pdf",
    "application/octet-stream",
    "",
}


class PdfProcessingError(Exception):
    """Raised when a PDF file is corrupted, encrypted, or has no extractable text."""


@dataclass
class ExtractedPage:
    page_number: int
    text: str
    ocr_used: bool = False


@dataclass
class ExtractedPdfResult:
    page_count: int
    pages: List[ExtractedPage]
    metadata: Dict[str, Any]
    ocr_pages_count: int


def sanitize_filename(raw_name: str) -> str:
    """Strip directory traversal segments and unsafe characters from uploaded filenames."""
    base = Path(raw_name or "document.pdf").name
    cleaned = _SAFE_FILENAME_RE.sub("_", base).strip()
    if not cleaned:
        cleaned = "document.pdf"
    if not cleaned.lower().endswith(".pdf"):
        cleaned = f"{cleaned}.pdf"
    return cleaned[:200]


def validate_pdf_upload(
    filename: str,
    content_type: Optional[str],
    data: bytes,
    max_size_bytes: int,
) -> tuple[str, str]:
    """Validate extension, MIME type, file size limit, and %PDF- magic header."""
    safe_name = sanitize_filename(filename)

    if not (filename or "").lower().endswith(".pdf"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid file extension for '{safe_name}'. Only .pdf files are permitted.",
        )

    normalized_ct = (content_type or "").split(";")[0].strip().lower()
    if normalized_ct not in _ALLOWED_CONTENT_TYPES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported MIME type '{normalized_ct}' for '{safe_name}'.",
        )

    if len(data) == 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Uploaded file '{safe_name}' is empty.",
        )

    if len(data) > max_size_bytes:
        limit_mb = max_size_bytes // (1024 * 1024)
        raise HTTPException(
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
            detail=f"File '{safe_name}' exceeds maximum upload size of {limit_mb} MB.",
        )

    if not data.lstrip()[:5].startswith(b"%PDF-"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"File '{safe_name}' does not appear to be a valid PDF (missing %PDF- header).",
        )

    sha256_hash = hashlib.sha256(data).hexdigest()
    return safe_name, sha256_hash


def _ocr_page_image(page: pymupdf.Page, tesseract_cmd: str = "") -> str:
    """Render a PDF page to an image and run Tesseract OCR."""
    if tesseract_cmd:
        pytesseract.pytesseract.tesseract_cmd = tesseract_cmd

    pix = page.get_pixmap(dpi=200)
    image = Image.open(io.BytesIO(pix.tobytes("png")))
    return pytesseract.image_to_string(image) or ""


def extract_pdf_pages(
    file_path: Path,
    ocr_enabled: bool = False,
    ocr_min_chars: int = 40,
    tesseract_cmd: str = "",
) -> ExtractedPdfResult:
    """Extract per-page text and metadata via PyMuPDF with optional OCR for scanned pages."""
    try:
        doc = pymupdf.open(str(file_path))
    except Exception as exc:
        raise PdfProcessingError("Corrupted or unreadable PDF file.") from exc

    try:
        if doc.is_encrypted:
            raise PdfProcessingError("Encrypted or password-protected PDFs are not supported.")

        page_count = doc.page_count
        if page_count == 0:
            raise PdfProcessingError("The uploaded PDF contains zero pages.")

        raw_meta = doc.metadata or {}
        clean_meta: Dict[str, Any] = {
            k: str(v)[:200]
            for k, v in raw_meta.items()
            if k in {"title", "author", "subject", "creator", "producer"} and v
        }

        pages: List[ExtractedPage] = []
        ocr_pages_count = 0
        ocr_binary_missing = False

        for page_idx in range(page_count):
            page = doc.load_page(page_idx)
            extracted = (page.get_text("text") or "").strip()
            ocr_used = False

            if len(extracted) < ocr_min_chars and ocr_enabled and not ocr_binary_missing:
                try:
                    ocr_text = _ocr_page_image(page, tesseract_cmd=tesseract_cmd).strip()
                    if ocr_text:
                        extracted = f"{extracted}\n{ocr_text}".strip() if extracted else ocr_text
                        ocr_used = True
                        ocr_pages_count += 1
                except pytesseract.TesseractNotFoundError:
                    ocr_binary_missing = True
                    logger.warning("OCR requested, but Tesseract binary was not found on host.")
                except Exception as exc:
                    logger.warning("OCR failed on page %d: %s", page_idx + 1, type(exc).__name__)

            if extracted:
                pages.append(
                    ExtractedPage(
                        page_number=page_idx + 1,
                        text=extracted,
                        ocr_used=ocr_used,
                    )
                )

        if not pages:
            hint = (
                "OCR ran but detected no readable text."
                if ocr_enabled and not ocr_binary_missing
                else "No extractable text found. If this is a scanned PDF, enable OCR in Settings."
            )
            raise PdfProcessingError(hint)

        return ExtractedPdfResult(
            page_count=page_count,
            pages=pages,
            metadata=clean_meta,
            ocr_pages_count=ocr_pages_count,
        )
    finally:
        doc.close()
