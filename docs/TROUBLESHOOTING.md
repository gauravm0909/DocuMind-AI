# DocuMind AI — Troubleshooting Guide

## 1. Backend Startup & Database Issues
- **`sqlalchemy.exc.OperationalError` connecting to PostgreSQL**:
  - Verify PostgreSQL is running and `DATABASE_URL` credentials in `.env` match.
  - For local development without PostgreSQL, set `DATABASE_URL=sqlite:///./storage/documind.db`.
- **`NoSuchModuleError` on Render (`postgres://...`)**:
  - Handled automatically by `normalize_database_url()` in `app/db/session.py`, converting `postgres://` and `postgresql://` to `postgresql+psycopg://`.
- **Alembic migration conflicts or missing tables**:
  - Run `alembic upgrade head` inside `backend/` with your `.env` active.

## 2. PDF Upload, Extraction & OCR Issues
- **`HTTP 400: missing %PDF- header`**:
  - The uploaded file was renamed to `.pdf` but is not a genuine PDF (e.g., HTML or text file). Re-export as a valid PDF.
- **`HTTP 413: exceeds maximum upload size`**:
  - Increase `MAX_UPLOAD_SIZE_MB` in `.env` (and `client_max_body_size` in `frontend/nginx.conf` if running Docker).
- **`No extractable text found. If this is a scanned PDF, enable OCR in Settings`**:
  - The PDF contains scanned images without an embedded text layer. Enable OCR in **Settings** (`ocr_enabled: true`) and verify `tesseract` is installed on the host (`tesseract --version`). If installed in a non-PATH location on Windows, set `TESSERACT_CMD=C:\\Program Files\\Tesseract-OCR\\tesseract.exe`.

## 3. Embeddings & ChromaDB Issues
- **Slow first upload or HuggingFace download timeout**:
  - On first run with `EMBEDDING_PROVIDER=sentence_transformers`, `all-MiniLM-L6-v2` (~90 MB) downloads from HuggingFace Hub.
  - For completely offline testing or demos without HF download, set `EMBEDDING_PROVIDER=hash`.
- **Stale vector results after changing chunk settings**:
  - Changing `chunk_size` or `chunk_overlap` affects newly uploaded PDFs. Re-upload existing PDFs to re-index them with the updated chunk size.

## 4. Gemini / Claude LLM Issues
- **Responses show `mock` / `grounded-mock-v1` provider**:
  - `GEMINI_API_KEY` (or `ANTHROPIC_API_KEY` when using Claude) is empty or `LLM_PROVIDER=mock`. Add a valid key to `.env` and restart the backend, or confirm Settings -> LLM Provider matches your configured key.
- **`HTTP 502: AI provider could not complete this request`**:
  - Check API key validity, billing/quota limits, outbound internet access, or increase `LLM_TIMEOUT_SECONDS`. Switch temporarily to `mock` or the alternate provider in Settings.

## 5. Frontend, CORS & PDF Viewer Issues
- **CORS blocked in browser console**:
  - Ensure `CORS_ORIGINS` in backend `.env` includes your exact frontend origin (e.g., `http://localhost:5173`).
- **`npm` blocked by Windows PowerShell Execution Policy**:
  - Use `npm.cmd` (e.g., `npm.cmd install`, `npm.cmd run dev`) instead of `npm` inside PowerShell.
- **PDF Viewer blank or worker error**:
  - Confirm `frontend/node_modules` is installed cleanly and `GET /documents/{id}/file` returns `200` with `Content-Type: application/pdf`.
