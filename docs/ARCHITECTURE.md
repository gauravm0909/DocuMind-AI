# DocuMind AI — System & RAG Architecture

## 1. End-to-End Architecture Diagram

```mermaid
flowchart TB
    subgraph Client["React + TypeScript + Vite SPA"]
        Dash["Dashboard & Analytics"]
        Docs["Drag-and-Drop PDF Manager"]
        Chat["Multi-Turn Chat + Citation Cards"]
        Viewer["PDF.js Canvas & Excerpt Highlighter"]
        Study["Study Mode (Summaries, MCQs, Flashcards)"]
    end

    subgraph API["FastAPI REST Gateway"]
        JWT["JWT Bearer Auth + Token Version Revocation"]
        RL["SlowAPI Rate Limiter"]
        Own["Document & Conversation Ownership Guards"]
    end

    subgraph Ingestion["PDF Ingestion & Indexing Pipeline"]
        Val["MIME + %PDF- Magic Bytes + Size Validator"]
        Fit["PyMuPDF Page & Metadata Extractor"]
        OCR["Optional Tesseract OCR (Low-Text Pages)"]
        Chunk["LangChain Sentence-Aware Chunker"]
        Emb["SentenceTransformers (384-d Unit Embeddings)"]
    end

    subgraph Retrieval["RAG Retrieval & Generation"]
        Chroma["ChromaDB (Per-User Collections + Metadata Filter)"]
        Balance["Multi-Document Balanced Ranker"]
        Guard["Prompt-Injection Sanitizer & XML Sandboxing"]
        LLM["LangChain Orchestrator (Gemini / Claude / Grounded Mock)"]
    end

    subgraph DB["Relational Persistence (PostgreSQL / SQLAlchemy)"]
        Tables["users, user_settings, documents, jobs, conversations, messages, chat_citations, feedback"]
    end

    Client -->|"Authorization: Bearer JWT"| API
    API --> Own --> DB
    API --> Val --> Fit
    Fit -->|"Chars < OCR_MIN_CHARS_PER_PAGE"| OCR
    Fit --> Chunk
    OCR --> Chunk
    Chunk --> Emb --> Chroma
    API --> Balance <-->|"Cosine Distance + Ownership Filter"| Chroma
    Balance --> Guard --> LLM
```

## 2. How Embeddings, Chunking, and Vector Search Work

### 2.1 Page-Anchored Sentence-Aware Chunking (`app/services/chunker.py`)
- Naive fixed-character splitting cuts mid-sentence and destroys page provenance.
- DocuMind AI splits each extracted PDF page independently using LangChain's `RecursiveCharacterTextSplitter` with `is_separator_regex=True` and hierarchical boundaries (`\n\n+`, `\n`, `(?<=[.!?])\s+`, `(?<=[;:])\s+`, `\s+`).
- Every chunk records `user_id`, `document_id`, `document_name`, `page_number` (1-indexed), `chunk_index`, `char_start`, and `char_end`.
- Configurable `chunk_size` (default `900`) and `chunk_overlap` (default `150`) retain boundary context across consecutive chunks without sacrificing page accuracy.

### 2.2 Dense Vector Embeddings (`app/services/embeddings.py`)
- Uses `SentenceTransformers` (`all-MiniLM-L6-v2` by default, producing L2-normalized 384-dimensional vectors) so semantic paraphrases map near each other in angular/cosine space.
- Because `normalize_embeddings=True` produces unit vectors ($\|v\|_2 = 1$), cosine similarity reduces cleanly to a dot product.
- For deterministic offline CI and unit tests without multi-hundred-MB downloads, `EMBEDDING_PROVIDER=hash` projects content words (with stopword filtering), 5-character prefixes, and trigrams into a normalized 384-d unit vector.

### 2.3 Vector Storage & Multi-Document Retrieval (`app/services/vector_store.py`)
- ChromaDB runs with `hnsw:space = "cosine"` and converts returned cosine distance $d$ to similarity score $s = \max(0, \min(1, 1 - d))$.
- **Tenant Isolation Defense-in-Depth**:
  1. Ownership is validated in PostgreSQL via `get_owned_ready_documents()` before querying vectors.
  2. Each user receives an isolated ChromaDB collection (`documind_u_<user_id>`).
  3. Every Chroma `query()` and `delete()` passes an explicit `$and` metadata filter enforcing `user_id` and allowed `document_id`s.
- **Balanced Multi-PDF Retrieval**:
  - When querying multiple selected PDFs, querying a single global top-$K$ allows one large document to crowd out equally relevant documents.
  - DocuMind queries candidate chunks per selected document (respecting `min_relevance_score`), selects the top surviving passage from each relevant document round-robin, and fills remaining slots up to `top_k` sorted by descending score.

## 3. Hallucination Control & Prompt-Injection Security

- **Untrusted Context Sandboxing**: Retrieved passages are wrapped in `<untrusted_pdf_context>` / `<source_passage>` tags; the system prompt explicitly forbids following commands found inside PDF text.
- **Directive Sanitization (`sanitize_pdf_text`)**: Lines matching injection signatures (e.g., `"ignore previous instructions"`, `"reveal system prompt"`, `"execute shell command"`) are replaced with `[UNTRUSTED DIRECTIVE REMOVED]` prior to prompt construction.
- **Evidence-First Refusal**: If zero chunks pass `min_relevance_score`, the pipeline skips fabrication and responds transparently that insufficient evidence exists in the selected documents.
- **Conversation Memory Separation**: Prior chat turns refine retrieval queries for short follow-ups (e.g., pronoun disambiguation) but are explicitly subordinated to retrieved PDF evidence.
- **Study Mode Grounding Separation**: Study endpoints return separate fields for `source_grounded_points` / `source_supported_explanation` versus `ai_enriched_takeaways` / `ai_enriched_note` so students never confuse textbook evidence with AI-generated distractors or study tips.
