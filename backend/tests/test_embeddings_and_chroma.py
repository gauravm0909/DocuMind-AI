import math
from fastapi.testclient import TestClient

from app.services.chunker import DocumentChunk
from app.services.embeddings import EmbeddingService
from app.services.vector_store import ChromaVectorStore
from tests.conftest import register_and_get_headers
from tests.pdf_helpers import make_pdf_bytes


def test_hash_embeddings_are_unit_normalized_and_semantically_consistent() -> None:
    svc = EmbeddingService(provider="hash")
    vecs = svc.embed_texts(
        [
            "neural network backpropagation gradient descent",
            "backpropagation gradient descent optimization",
            "mediterranean olive oil pasta recipe",
        ]
    )
    assert len(vecs) == 3
    assert len(vecs[0]) == 384

    for v in vecs:
        norm = math.sqrt(sum(x * x for x in v))
        assert abs(norm - 1.0) < 1e-5

    def cosine(a, b):
        return sum(x * y for x, y in zip(a, b))

    sim_related = cosine(vecs[0], vecs[1])
    sim_unrelated = cosine(vecs[0], vecs[2])
    assert sim_related > sim_unrelated


def test_chromadb_upsert_query_and_delete(test_env) -> None:
    embedder = EmbeddingService(provider="hash")
    store = ChromaVectorStore(persist_dir=str(test_env["chroma_dir"]))

    chunks = [
        DocumentChunk(
            user_id="u1",
            document_id="doc-a",
            document_name="a.pdf",
            page_number=1,
            chunk_index=0,
            text="Transformers rely on multi-head self-attention layers for sequence modeling.",
            char_start=0,
            char_end=73,
        ),
        DocumentChunk(
            user_id="u1",
            document_id="doc-a",
            document_name="a.pdf",
            page_number=2,
            chunk_index=1,
            text="PostgreSQL provides ACID transactions and relational foreign key constraints.",
            char_start=0,
            char_end=77,
        ),
    ]
    vectors = embedder.embed_texts([c.text for c in chunks])
    assert store.upsert_chunks("u1", chunks, vectors) == 2

    q_vec = embedder.embed_query("How does self-attention work in transformers?")
    hits = store.query(
        user_id="u1",
        query_embedding=q_vec,
        document_ids=["doc-a"],
        top_k=2,
        min_relevance_score=0.0,
    )
    assert len(hits) == 2
    assert hits[0].page_number == 1
    assert "self-attention" in hits[0].text

    store.delete_document("u1", "doc-a")
    after_del = store.query(
        user_id="u1",
        query_embedding=q_vec,
        document_ids=["doc-a"],
        top_k=2,
        min_relevance_score=0.0,
    )
    assert after_del == []


def test_semantic_search_endpoint(client: TestClient) -> None:
    headers = register_and_get_headers(client, email="search@example.com")
    pdf_bytes = make_pdf_bytes(
        [
            "ChromaDB stores dense embeddings with metadata filtering for rapid vector search.",
            "Docker Compose orchestrates PostgreSQL, FastAPI, and Nginx containers.",
        ]
    )
    up = client.post(
        "/documents/upload",
        headers=headers,
        files=[("files", ("architecture.pdf", pdf_bytes, "application/pdf"))],
    )
    assert up.status_code == 201

    search_res = client.get(
        "/documents/search",
        params={"q": "vector search with ChromaDB embeddings"},
        headers=headers,
    )
    assert search_res.status_code == 200
    hits = search_res.json()
    assert len(hits) >= 1
    assert hits[0]["document_name"] == "architecture.pdf"
    assert hits[0]["page_number"] == 1
