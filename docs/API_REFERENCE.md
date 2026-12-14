# DocuMind AI — REST API Reference

Base URL (local): `http://localhost:8000` (interactive OpenAPI Swagger UI available at `/docs`).
All protected endpoints require header: `Authorization: Bearer <access_token>`.

---

## 1. Health
- `GET /health` — Returns service health, app name, environment, and UTC timestamp.

## 2. Authentication (`/auth`)
- `POST /auth/register` (`201 Created`)
  - Body: `{ "email": "user@example.com", "full_name": "Jane Doe", "password": "StrongPassword123!" }`
  - Returns: `{ "access_token": "...", "token_type": "bearer", "user": { ... } }`
- `POST /auth/login` (`200 OK`)
  - Body: `{ "email": "user@example.com", "password": "StrongPassword123!" }`
  - Returns: `AuthResponse`
- `POST /auth/logout` (`200 OK`, Auth required)
  - Increments `users.token_version`, immediately invalidating all previously issued JWTs for the user.
- `GET /auth/me` (`200 OK`, Auth required)
  - Returns the authenticated `UserResponse`.

## 3. Documents (`/documents`, Auth required)
- `POST /documents/upload` (`201 Created`)
  - Multipart form field `files` (one or multiple `.pdf` files).
  - Validates extension, MIME type, size limit (`MAX_UPLOAD_SIZE_MB`), and `%PDF-` magic header. Corrupted PDFs persist with `status: "failed"` and `error_message` populated.
- `GET /documents?q=&status=` (`200 OK`)
  - Lists owned documents filtered by optional filename substring `q` and `status` (`ready`, `processing`, `failed`).
- `GET /documents/search?q=...&document_ids=...&top_k=8` (`200 OK`)
  - Runs semantic vector search across owned indexed PDFs and returns matching excerpts with page numbers and relevance scores.
- `GET /documents/{document_id}` (`200 OK`)
  - Returns document metadata and latest `DocumentProcessingJob` telemetry.
- `PATCH /documents/{document_id}` (`200 OK`)
  - Body: `{ "filename": "renamed.pdf" }`
- `GET /documents/{document_id}/file` (`200 OK`)
  - Streams raw `application/pdf` bytes for authenticated PDF.js rendering.
- `DELETE /documents/{document_id}` (`200 OK`)
  - Deletes ChromaDB vectors, PDF file on disk, and PostgreSQL records.

## 4. Chat & Conversations (`/chat`, `/conversations`, Auth required)
- `POST /chat` (`200 OK`)
  - Body:
    ```json
    {
      "message": "How does multi-head attention work?",
      "conversation_id": null,
      "document_ids": ["<uuid>"],
      "top_k": 5,
      "llm_provider": "gemini",
      "regenerate_from_message_id": null
    }
    ```
  - Returns `{ "conversation_id": "...", "user_message": {...}, "assistant_message": { "citations": [...], "suggested_questions": [...] } }`.
- `GET /conversations` (`200 OK`) — Lists owned conversations sorted by recent activity.
- `GET /conversations/{conversation_id}` (`200 OK`) — Returns full message history, citations, and user feedback state.
- `DELETE /conversations/{conversation_id}` (`200 OK`) — Deletes owned conversation.
- `POST /conversations/messages/{message_id}/feedback` (`200 OK`)
  - Body: `{ "rating": "up" | "down", "comment": "Optional note" }`

## 5. AI & Study Mode (`/ai`, Auth required)
- `POST /ai/summarize` (`200 OK`)
  - Body: `{ "document_ids": ["..."], "mode": "short" | "detailed" | "chapter_wise" | "important_points", "chapter_or_topic": "optional" }`
- `POST /ai/generate-mcq` (`200 OK`)
  - Body: `{ "document_ids": ["..."], "count": 5, "topic": "optional", "difficulty": "easy" | "medium" | "hard" }`
- `POST /ai/generate-flashcards` (`200 OK`)
  - Body: `{ "document_ids": ["..."], "count": 5, "topic": "optional" }`
- `POST /ai/study-materials` (`200 OK`)
  - Body: `{ "document_ids": ["..."], "material_type": "short_answer" | "long_answer" | "key_definitions" | "important_notes" | "simple_explanation", "topic": "optional", "count": 5 }`

## 6. Dashboard & Settings (`/dashboard`, `/settings`, Auth required)
- `GET /dashboard/stats` (`200 OK`) — Document counts, indexed pages, conversation metrics, recent lists, and 7-day activity time series.
- `GET /settings` (`200 OK`) / `PUT /settings` (`200 OK`) — Retrieve and update LLM provider, model, `top_k`, `min_relevance_score`, `chunk_size`, `chunk_overlap`, `ocr_enabled`, and `theme`.
