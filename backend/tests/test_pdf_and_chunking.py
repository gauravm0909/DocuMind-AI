from fastapi.testclient import TestClient

from app.services.chunker import chunk_extracted_pages
from app.services.pdf_processor import ExtractedPage
from tests.conftest import register_and_get_headers
from tests.pdf_helpers import make_pdf_bytes


def test_pdf_upload_extraction_rename_file_and_delete(client: TestClient) -> None:
    headers = register_and_get_headers(client, email="docs@example.com")
    pdf_bytes = make_pdf_bytes(
        [
            "Retrieval-Augmented Generation combines vector search with large language models.",
            "PyMuPDF extracts text and page numbers accurately from uploaded PDF documents.",
        ],
        title="RAG Architecture Guide",
    )

    upload_res = client.post(
        "/documents/upload",
        headers=headers,
        files=[("files", ("rag_guide.pdf", pdf_bytes, "application/pdf"))],
    )
    assert upload_res.status_code == 201, upload_res.text
    docs = upload_res.json()
    assert len(docs) == 1
    doc = docs[0]
    assert doc["status"] == "ready"
    assert doc["page_count"] == 2
    assert doc["latest_job"]["chunks_created"] >= 2

    doc_id = doc["id"]

    # Fetch document detail
    get_res = client.get(f"/documents/{doc_id}", headers=headers)
    assert get_res.status_code == 200
    assert get_res.json()["filename"] == "rag_guide.pdf"

    # Fetch raw PDF binary for viewer
    file_res = client.get(f"/documents/{doc_id}/file", headers=headers)
    assert file_res.status_code == 200
    assert file_res.headers["content-type"] == "application/pdf"
    assert file_res.content[:5] == b"%PDF-"

    # Rename document
    rename_res = client.patch(
        f"/documents/{doc_id}",
        headers=headers,
        json={"filename": "updated_rag_guide.pdf"},
    )
    assert rename_res.status_code == 200
    assert rename_res.json()["filename"] == "updated_rag_guide.pdf"

    # Delete document
    del_res = client.delete(f"/documents/{doc_id}", headers=headers)
    assert del_res.status_code == 200
    assert client.get(f"/documents/{doc_id}", headers=headers).status_code == 404


def test_corrupted_pdf_records_failed_status(client: TestClient) -> None:
    headers = register_and_get_headers(client, email="corrupt@example.com")
    corrupt_bytes = b"%PDF-1.4\n%%CORRUPTED_STREAM_DATA_WITHOUT_XREF_OR_PAGES"

    res = client.post(
        "/documents/upload",
        headers=headers,
        files=[("files", ("broken.pdf", corrupt_bytes, "application/pdf"))],
    )
    assert res.status_code == 201
    doc = res.json()[0]
    assert doc["status"] == "failed"
    assert doc["error_message"] is not None
    assert doc["latest_job"]["status"] == "failed"


def test_sentence_aware_chunking_preserves_pages_and_sentences() -> None:
    pages = [
        ExtractedPage(
            page_number=1,
            text=(
                "Sentence one introduces vector databases. "
                "Sentence two explains cosine similarity clearly. "
                "Sentence three covers chunk overlap for boundary continuity. "
                "Sentence four discusses metadata preservation across pages."
            ),
        ),
        ExtractedPage(
            page_number=2,
            text="Page two begins a completely separate section about Gemini grounding.",
        ),
    ]

    chunks = chunk_extracted_pages(
        user_id="user-1",
        document_id="doc-1",
        document_name="sample.pdf",
        pages=pages,
        chunk_size=120,
        chunk_overlap=30,
    )

    assert len(chunks) >= 3
    page_1_chunks = [c for c in chunks if c.page_number == 1]
    page_2_chunks = [c for c in chunks if c.page_number == 2]
    assert len(page_1_chunks) >= 2
    assert len(page_2_chunks) == 1
    assert "Gemini grounding" in page_2_chunks[0].text
    assert [c.chunk_index for c in chunks] == list(range(len(chunks)))


def test_scanned_pdf_triggers_optional_ocr_and_handles_missing_tesseract(
    client: TestClient, monkeypatch
) -> None:
    import io
    from PIL import Image
    from reportlab.lib.utils import ImageReader
    from reportlab.pdfgen import canvas
    import pytesseract

    # Create a real image-only PDF with zero embedded text
    img_buf = io.BytesIO()
    Image.new("RGB", (200, 80), color="white").save(img_buf, format="PNG")
    img_buf.seek(0)
    pdf_buf = io.BytesIO()
    c = canvas.Canvas(pdf_buf)
    c.drawImage(ImageReader(img_buf), 50, 650, width=200, height=80)
    c.showPage()
    c.save()
    scanned_bytes = pdf_buf.getvalue()

    headers = register_and_get_headers(client, email="ocr@example.com")
    client.put("/settings", headers=headers, json={"ocr_enabled": True})

    # Case 1: Tesseract binary missing -> graceful failed status without 500
    def raise_missing(*_args, **_kwargs):
        raise pytesseract.TesseractNotFoundError()

    monkeypatch.setattr("app.services.pdf_processor._ocr_page_image", raise_missing)
    fail_res = client.post(
        "/documents/upload",
        headers=headers,
        files=[("files", ("scanned_no_bin.pdf", scanned_bytes, "application/pdf"))],
    )
    assert fail_res.status_code == 201
    assert fail_res.json()[0]["status"] == "failed"

    # Case 2: OCR succeeds -> indexes OCR text cleanly
    monkeypatch.setattr(
        "app.services.pdf_processor._ocr_page_image",
        lambda *_args, **_kwargs: "Scanned invoice total equals 1250 USD.",
    )
    ok_res = client.post(
        "/documents/upload",
        headers=headers,
        files=[("files", ("scanned_ok.pdf", scanned_bytes, "application/pdf"))],
    )
    assert ok_res.status_code == 201
    ok_doc = ok_res.json()[0]
    assert ok_doc["status"] == "ready"
    assert ok_doc["latest_job"]["ocr_pages_count"] == 1

