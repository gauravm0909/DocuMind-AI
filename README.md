# DocuMind AI — Intelligent PDF Knowledge Assistant

A production-quality, full-stack **Retrieval-Augmented Generation (RAG)** PDF Question Answering and Study Platform built with **React, TypeScript, Tailwind CSS, FastAPI, PostgreSQL, SQLAlchemy, PyMuPDF, SentenceTransformers, LangChain, ChromaDB, Gemini API, and optional Claude API**.

Users can securely upload multiple PDFs, run semantic search across documents, chat across single or multiple PDFs with clickable page-level citations and live PDF highlighting, and generate grounded study guides, MCQs, flashcards, and revision notes.

---

## Key Features

- **Real End-to-End RAG Pipeline**: PyMuPDF page-level extraction (with optional Tesseract OCR for scanned PDFs), sentence-aware recursive chunking with page preservation, SentenceTransformer embeddings (`all-MiniLM-L6-v2`), user-isolated ChromaDB cosine search, and LangChain LLM orchestration.
- **Grounded Answers & Clickable Citations**: Inline `[Document Name, p. X]` references, relevance filtering (`min_relevance_score`), honest refusal when evidence is absent, and clickable citation cards that jump the embedded **PDF.js viewer** straight to the cited page with excerpt highlighting.
- **Multi-PDF Chat & Memory**: Ask questions across one or multiple selected PDFs with multi-turn conversation history, suggested follow-ups, answer regeneration, and thumbs-up/down feedback.
- **Dedicated Study Mode**: Short, detailed, chapter-wise, and key-point summaries; interactive MCQ quizzes; flip-card flashcards; short/long-answer exam questions; key definitions; revision notes; and simplified concept explanations—clearly distinguishing **source-grounded evidence** from **AI-enriched study aids**.
- **Security & Data Isolation**: JWT authentication with `bcrypt` hashing and `token_version` logout revocation, strict per-user ownership checks in PostgreSQL and ChromaDB, `%PDF-` magic-header & size validation, SlowAPI rate limiting, log redaction, and PDF prompt-injection sanitization.
- **SaaS Dashboard & UI**: Light/dark mode, Recharts 7-day activity analytics, document status/error tracking, filename & semantic search, and customizable RAG settings.

---

## System Architecture

```mermaid
flowchart LR
    React["React + TS + Vite + PDF.js"] -->|"JWT Bearer"| FastAPI["FastAPI Gateway + Rate Limit"]
    FastAPI --> PG["PostgreSQL + SQLAlchemy"]
    FastAPI --> PyMuPDF["PyMuPDF + Optional OCR"]
    PyMuPDF --> Chunker["LangChain Sentence Chunker"]
    Chunker --> Emb["SentenceTransformers"]
    Emb --> Chroma["ChromaDB (User-Isolated)"]
    FastAPI --> RAG["RAG Retriever + Injection Guard"]
    RAG <--> Chroma
    RAG --> LLM["Gemini / Claude / Grounded Mock"]
```

For the full architectural breakdown (embeddings, chunking, vector search, prompt-injection defense), see [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

---

## Tech Stack

- **Frontend**: React 18, TypeScript, Vite, Tailwind CSS, Lucide React, Recharts, `pdfjs-dist`, `react-markdown`
- **Backend**: Python, FastAPI, Pydantic v2, SlowAPI, SQLAlchemy 2.0, Alembic
- **AI & Document Processing**: PyMuPDF, Tesseract OCR (optional), LangChain, SentenceTransformers, Google Gemini API (primary), Anthropic Claude API (optional), Grounded Mock Mode
- **Databases**: PostgreSQL 16 (with SQLite local dev/test parity), ChromaDB (persistent vector store)
- **Deployment & Testing**: Docker, Docker Compose, Nginx, Render, Vercel, `pytest`, `vitest`

---

## Installation & Local Development

### 1. Environment Variables
Copy `.env.example` to `.env` at the repository root and configure values as needed:
```bash
cp .env.example .env
```
Key variables (see `.env.example` for full list):
- `JWT_SECRET_KEY`: Random secret (>= 32 chars)
- `DATABASE_URL`: PostgreSQL URL (or `sqlite:///./storage/documind.db` for local dev without Postgres)
- `GEMINI_API_KEY`: Google Gemini API key (optional; uses Safe Grounded Mock Mode if blank)
- `ANTHROPIC_API_KEY`: Optional Anthropic Claude API key
- `EMBEDDING_PROVIDER`: `sentence_transformers` (default) or `hash` (fast offline deterministic mode)

### 2. Backend Setup (FastAPI)
```bash
cd backend
python -m venv .venv
# Windows PowerShell:
.\.venv\Scripts\Activate.ps1
# macOS/Linux:
# source .venv/bin/activate

pip install -r requirements.txt
alembic upgrade head
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```
API docs will be available at `http://localhost:8000/docs`.

### 3. Frontend Setup (React + Vite)
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`. *(On Windows PowerShell with script restrictions, run `npm.cmd install` and `npm.cmd run dev`.)*

---

## Running Tests

**Backend (`pytest`)**:
```bash
cd backend
.\.venv\Scripts\python.exe -m pytest
```

**Frontend (`tsc`, `vitest`, `vite build`)**:
```bash
cd frontend
npm.cmd run typecheck
npm.cmd run test
npm.cmd run build
```

---

## Deployment

### Docker Compose (Full Stack: PostgreSQL + FastAPI + Nginx SPA)
```bash
cp .env.example .env
# Edit .env with strong JWT_SECRET_KEY and GEMINI_API_KEY
docker compose up --build -d
```
- Frontend & Nginx reverse proxy: `http://localhost:3000`
- Backend API & Swagger docs: `http://localhost:8000/docs`

### Render (Backend + Managed PostgreSQL) & Vercel (Frontend)
1. **Backend on Render**: Connect this repository using [render.yaml](render.yaml). Set `GEMINI_API_KEY`, `ANTHROPIC_API_KEY` (optional), and update `CORS_ORIGINS` to your Vercel URL.
2. **Frontend on Vercel**: Import the `frontend/` directory as the root directory in Vercel (uses [frontend/vercel.json](frontend/vercel.json) SPA rewrites). Set environment variable `VITE_API_BASE_URL` to your Render backend HTTPS URL.

---

## Documentation Index

- **Architecture, Embeddings & Chunking Deep Dive**: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- **REST API Reference**: [docs/API_REFERENCE.md](docs/API_REFERENCE.md)
- **28 Technical Interview Questions & Answers**: [docs/INTERVIEW_QA.md](docs/INTERVIEW_QA.md)
- **Troubleshooting Guide**: [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md)

---

## Portfolio Resume Bullet Points

- **Architected and built DocuMind AI, a full-stack Retrieval-Augmented Generation (RAG) PDF Knowledge Assistant** using FastAPI, PostgreSQL, PyMuPDF, SentenceTransformers, LangChain, ChromaDB, and React/TypeScript—featuring multi-document balanced semantic retrieval, clickable PDF.js page-level citation highlighting, and Study Mode quiz/flashcard generation.
- **Engineered production-grade security and reliability across the AI pipeline**, implementing token-versioned JWT revocation, per-user ChromaDB collection and metadata isolation, `%PDF-` magic-header validation, PDF prompt-injection sanitization, optional Tesseract OCR fallback, and automated verification via a 25-test `pytest` suite and Docker Compose stack.
