from dataclasses import dataclass
import math
from pathlib import Path
from typing import Any, Dict, List

import chromadb

from app.core.config import get_settings
from app.services.chunker import DocumentChunk


@dataclass
class RetrievedChunk:
    document_id: str
    document_name: str
    page_number: int
    chunk_index: int
    text: str
    relevance_score: float
    ocr_used: bool = False


class ChromaVectorStore:
    """User-isolated ChromaDB persistent vector store enforcing collection & metadata filtering."""

    def __init__(self, persist_dir: str | None = None) -> None:
        settings = get_settings()
        path = Path(persist_dir or settings.CHROMA_PERSIST_DIR)
        path.mkdir(parents=True, exist_ok=True)
        self._client = chromadb.PersistentClient(path=str(path))

    @staticmethod
    def _collection_name(user_id: str) -> str:
        safe = user_id.replace("-", "_")
        return f"documind_u_{safe}"

    def _get_collection(self, user_id: str):
        return self._client.get_or_create_collection(
            name=self._collection_name(user_id),
            metadata={"hnsw:space": "cosine"},
        )

    def upsert_chunks(
        self,
        user_id: str,
        chunks: List[DocumentChunk],
        embeddings: List[List[float]],
    ) -> int:
        if not chunks:
            return 0
        if len(chunks) != len(embeddings):
            raise ValueError("Chunks and embeddings length mismatch.")

        collection = self._get_collection(user_id)
        ids = [f"{c.document_id}_{c.chunk_index}" for c in chunks]
        documents = [c.text for c in chunks]
        metadatas: List[Dict[str, Any]] = [
            {
                "user_id": c.user_id,
                "document_id": c.document_id,
                "document_name": c.document_name,
                "page_number": int(c.page_number),
                "chunk_index": int(c.chunk_index),
                "ocr_used": bool(c.ocr_used),
            }
            for c in chunks
        ]
        collection.upsert(
            ids=ids,
            embeddings=embeddings,
            documents=documents,
            metadatas=metadatas,
        )
        return len(chunks)

    def _query_single_filter(
        self,
        *,
        collection,
        user_id: str,
        query_embedding: List[float],
        where_filter: Dict[str, Any],
        n_results: int,
        min_relevance_score: float,
    ) -> List[RetrievedChunk]:
        results = collection.query(
            query_embeddings=[query_embedding],
            n_results=n_results,
            where=where_filter,
            include=["documents", "metadatas", "distances"],
        )

        docs_list = (results.get("documents") or [[]])[0]
        metas_list = (results.get("metadatas") or [[]])[0]
        dists_list = (results.get("distances") or [[]])[0]

        hits: List[RetrievedChunk] = []
        for text, meta, dist in zip(docs_list, metas_list, dists_list):
            if not meta or meta.get("user_id") != user_id:
                continue
            similarity = max(0.0, min(1.0, 1.0 - float(dist)))
            if similarity < min_relevance_score:
                continue
            hits.append(
                RetrievedChunk(
                    document_id=str(meta["document_id"]),
                    document_name=str(meta["document_name"]),
                    page_number=int(meta["page_number"]),
                    chunk_index=int(meta["chunk_index"]),
                    text=str(text),
                    relevance_score=round(similarity, 4),
                    ocr_used=bool(meta.get("ocr_used", False)),
                )
            )
        return hits

    def query(
        self,
        *,
        user_id: str,
        query_embedding: List[float],
        document_ids: List[str],
        top_k: int = 5,
        min_relevance_score: float = 0.0,
    ) -> List[RetrievedChunk]:
        if not document_ids:
            return []

        collection = self._get_collection(user_id)
        total = collection.count()
        if total == 0:
            return []

        if len(document_ids) == 1:
            hits = self._query_single_filter(
                collection=collection,
                user_id=user_id,
                query_embedding=query_embedding,
                where_filter={"$and": [{"user_id": user_id}, {"document_id": document_ids[0]}]},
                n_results=min(max(1, top_k), total),
                min_relevance_score=min_relevance_score,
            )
            hits.sort(key=lambda h: h.relevance_score, reverse=True)
            return hits[:top_k]

        # Multi-document balanced retrieval: collect candidates per selected document so one doc
        # cannot crowd out other relevant PDFs, while still enforcing min_relevance_score.
        per_doc_k = min(total, max(2, math.ceil(top_k / len(document_ids)) + 1))
        by_doc: Dict[str, List[RetrievedChunk]] = {}
        for doc_id in document_ids:
            doc_hits = self._query_single_filter(
                collection=collection,
                user_id=user_id,
                query_embedding=query_embedding,
                where_filter={"$and": [{"user_id": user_id}, {"document_id": doc_id}]},
                n_results=per_doc_k,
                min_relevance_score=min_relevance_score,
            )
            doc_hits.sort(key=lambda h: h.relevance_score, reverse=True)
            if doc_hits:
                by_doc[doc_id] = doc_hits

        # Round-robin pick the top chunk from each relevant doc first, then fill remaining slots by score
        selected: List[RetrievedChunk] = []
        seen_keys = set()
        for doc_hits in by_doc.values():
            lead = doc_hits[0]
            key = (lead.document_id, lead.page_number, lead.chunk_index)
            if key not in seen_keys:
                seen_keys.add(key)
                selected.append(lead)

        remaining: List[RetrievedChunk] = []
        for doc_hits in by_doc.values():
            remaining.extend(doc_hits[1:])
        remaining.sort(key=lambda h: h.relevance_score, reverse=True)

        for hit in remaining:
            if len(selected) >= top_k:
                break
            key = (hit.document_id, hit.page_number, hit.chunk_index)
            if key not in seen_keys:
                seen_keys.add(key)
                selected.append(hit)

        selected.sort(key=lambda h: h.relevance_score, reverse=True)
        return selected[:top_k]

    def get_document_chunks(
        self,
        *,
        user_id: str,
        document_ids: List[str],
        limit: int = 20,
    ) -> List[RetrievedChunk]:
        """Fetch ordered chunks directly from ChromaDB for summarization or broad study generation."""
        if not document_ids:
            return []
        collection = self._get_collection(user_id)
        if collection.count() == 0:
            return []

        where_filter: Dict[str, Any] = (
            {"$and": [{"user_id": user_id}, {"document_id": document_ids[0]}]}
            if len(document_ids) == 1
            else {"$and": [{"user_id": user_id}, {"document_id": {"$in": document_ids}}]}
        )

        raw = collection.get(
            where=where_filter,
            limit=limit,
            include=["documents", "metadatas"],
        )
        docs_list = raw.get("documents") or []
        metas_list = raw.get("metadatas") or []

        items: List[RetrievedChunk] = []
        for text, meta in zip(docs_list, metas_list):
            if not meta or meta.get("user_id") != user_id:
                continue
            items.append(
                RetrievedChunk(
                    document_id=str(meta["document_id"]),
                    document_name=str(meta["document_name"]),
                    page_number=int(meta["page_number"]),
                    chunk_index=int(meta["chunk_index"]),
                    text=str(text),
                    relevance_score=1.0,
                    ocr_used=bool(meta.get("ocr_used", False)),
                )
            )

        items.sort(key=lambda item: (item.document_name, item.page_number, item.chunk_index))
        return items

    def delete_document(self, user_id: str, document_id: str) -> None:
        collection = self._get_collection(user_id)
        if collection.count() == 0:
            return
        collection.delete(
            where={
                "$and": [
                    {"user_id": user_id},
                    {"document_id": document_id},
                ]
            }
        )
