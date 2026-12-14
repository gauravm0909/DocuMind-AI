import hashlib
import math
import re
from threading import Lock
from typing import Dict, List

from app.core.config import get_settings
from app.core.logging_config import get_logger

logger = get_logger(__name__)

_TOKEN_RE = re.compile(r"[a-z0-9]+")
_STOPWORDS = {
    "a", "an", "and", "are", "as", "at", "be", "by", "do", "does", "for",
    "from", "how", "in", "into", "is", "it", "of", "on", "or", "page", "that",
    "the", "these", "this", "to", "together", "using", "what", "where", "which",
    "with", "work",
}


class EmbeddingService:
    """Generates normalized vector embeddings via SentenceTransformers or deterministic hash projection."""

    _model_cache: Dict[str, object] = {}
    _lock = Lock()

    def __init__(
        self,
        provider: str | None = None,
        model_name: str | None = None,
        hash_dim: int = 384,
    ) -> None:
        settings = get_settings()
        self.provider = (provider or settings.EMBEDDING_PROVIDER).lower()
        self.model_name = model_name or settings.EMBEDDING_MODEL
        self.hash_dim = hash_dim

    def _get_sentence_transformer(self):
        with self._lock:
            cached = self._model_cache.get(self.model_name)
            if cached is None:
                from sentence_transformers import SentenceTransformer

                logger.info("Loading SentenceTransformer embedding model '%s'", self.model_name)
                cached = SentenceTransformer(self.model_name)
                self._model_cache[self.model_name] = cached
            return cached

    def _hash_embed_one(self, text: str) -> List[float]:
        """Deterministic 384-d unit vector from content tokens and prefixes for offline/test parity."""
        vec = [0.0] * self.hash_dim
        raw_tokens = _TOKEN_RE.findall(text.lower())
        tokens = [t for t in raw_tokens if len(t) > 1 and t not in _STOPWORDS] or raw_tokens
        if not tokens:
            vec[0] = 1.0
            return vec

        features: List[tuple[str, float]] = []
        for tok in tokens:
            features.append((f"w:{tok}", 3.0))
            if len(tok) >= 5:
                features.append((f"p:{tok[:5]}", 2.0))
            if len(tok) >= 4:
                for i in range(len(tok) - 2):
                    features.append((f"g:{tok[i : i + 3]}", 0.2))

        for feat, weight in features:
            digest = hashlib.blake2b(feat.encode("utf-8"), digest_size=8).digest()
            raw = int.from_bytes(digest, "little")
            idx = raw % self.hash_dim
            sign = 1.0 if ((raw >> 17) & 1) == 0 else -1.0
            vec[idx] += sign * weight

        norm = math.sqrt(sum(v * v for v in vec))
        if norm == 0.0:
            vec[0] = 1.0
            return vec
        return [v / norm for v in vec]

    def embed_texts(self, texts: List[str]) -> List[List[float]]:
        if not texts:
            return []

        if self.provider == "hash":
            return [self._hash_embed_one(t) for t in texts]

        if self.provider == "sentence_transformers":
            model = self._get_sentence_transformer()
            vectors = model.encode(
                texts,
                normalize_embeddings=True,
                show_progress_bar=False,
            )
            return [vec.tolist() for vec in vectors]

        raise ValueError(f"Unsupported embedding provider: {self.provider}")

    def embed_query(self, query: str) -> List[float]:
        return self.embed_texts([query])[0]
