from dataclasses import dataclass
import json
import re
from typing import Any, Dict, List, Optional, Sequence, Tuple

from langchain_core.messages import AIMessage, BaseMessage, HumanMessage, SystemMessage

from app.core.config import get_settings
from app.core.logging_config import get_logger
from app.services.rag_pipeline import RAG_SYSTEM_PROMPT, sanitize_pdf_text
from app.services.vector_store import RetrievedChunk

logger = get_logger(__name__)

_SENTENCE_SPLIT_RE = re.compile(r"(?<=[.!?])\s+")
_WORD_RE = re.compile(r"[a-z0-9]{3,}")


class LLMProviderError(Exception):
    """Raised when a configured external LLM provider fails cleanly."""


@dataclass
class ChatGenerationOutput:
    answer: str
    provider_used: str
    model_used: str
    is_grounded: bool
    suggested_questions: List[str]


def _extract_json_block(raw_text: str) -> Any:
    """Parse JSON object/array from an LLM reply, stripping optional Markdown code fences."""
    cleaned = raw_text.strip()
    fence_match = re.search(r"```(?:json)?\s*([\s\S]*?)```", cleaned, re.IGNORECASE)
    if fence_match:
        cleaned = fence_match.group(1).strip()
    return json.loads(cleaned)


def _split_sentences(text: str) -> List[str]:
    clean = re.sub(r"\s+", " ", text).strip()
    return [s.strip() for s in _SENTENCE_SPLIT_RE.split(clean) if len(s.strip()) > 15]


class LLMProviderService:
    """Unified LLM orchestrator supporting Gemini (primary), Claude (optional), and Grounded Mock Mode."""

    def __init__(self) -> None:
        self.settings = get_settings()

    def resolve_provider_and_model(
        self,
        requested_provider: Optional[str] = None,
        requested_model: Optional[str] = None,
    ) -> Tuple[str, str]:
        provider = (requested_provider or self.settings.LLM_PROVIDER or "gemini").lower()

        if provider == "gemini":
            if not self.settings.GEMINI_API_KEY.strip():
                logger.info("GEMINI_API_KEY not configured; falling back to safe grounded mock mode.")
                return "mock", "grounded-mock-v1"
            return "gemini", requested_model or self.settings.GEMINI_MODEL

        if provider == "claude":
            if not self.settings.ANTHROPIC_API_KEY.strip():
                logger.info("ANTHROPIC_API_KEY not configured; falling back to safe grounded mock mode.")
                return "mock", "grounded-mock-v1"
            model = (
                requested_model
                if requested_model and "claude" in requested_model.lower()
                else self.settings.CLAUDE_MODEL
            )
            return "claude", model

        return "mock", "grounded-mock-v1"

    def _invoke_langchain_model(
        self,
        *,
        provider: str,
        model_name: str,
        messages: List[BaseMessage],
    ) -> str:
        try:
            if provider == "gemini":
                from langchain_google_genai import ChatGoogleGenerativeAI

                llm = ChatGoogleGenerativeAI(
                    model=model_name,
                    google_api_key=self.settings.GEMINI_API_KEY,
                    temperature=self.settings.LLM_TEMPERATURE,
                    timeout=self.settings.LLM_TIMEOUT_SECONDS,
                )
                response = llm.invoke(messages)
                return str(response.content)

            if provider == "claude":
                from langchain_anthropic import ChatAnthropic

                llm = ChatAnthropic(
                    model=model_name,
                    api_key=self.settings.ANTHROPIC_API_KEY,
                    temperature=self.settings.LLM_TEMPERATURE,
                    timeout=self.settings.LLM_TIMEOUT_SECONDS,
                )
                response = llm.invoke(messages)
                return str(response.content)

            raise ValueError(f"Unexpected live provider: {provider}")
        except Exception as exc:
            logger.error("LLM provider '%s' invocation failed: %s", provider, type(exc).__name__)
            raise LLMProviderError(
                f"The {provider.title()} AI provider could not complete this request right now. "
                "Please verify API credentials or switch provider in Settings."
            ) from exc

    def _build_mock_chat_answer(
        self,
        *,
        question: str,
        chunks: List[RetrievedChunk],
    ) -> ChatGenerationOutput:
        if not chunks:
            return ChatGenerationOutput(
                answer=(
                    "I could not find sufficient evidence in the selected PDF document(s) to answer "
                    "that question reliably. Please try asking about topics covered in your uploaded "
                    "files or select additional documents."
                ),
                provider_used="mock",
                model_used="grounded-mock-v1",
                is_grounded=False,
                suggested_questions=[
                    "What are the main topics covered in the selected documents?",
                    "Summarize the first few pages with page references.",
                ],
            )

        q_words = set(_WORD_RE.findall(question.lower()))
        scored_sentences: List[Tuple[float, RetrievedChunk, str]] = []
        for chunk in chunks:
            for sent in _split_sentences(chunk.text):
                if "[UNTRUSTED DIRECTIVE REMOVED]" in sent:
                    continue
                s_words = set(_WORD_RE.findall(sent.lower()))
                overlap = len(q_words & s_words)
                rank = overlap * 1.5 + chunk.relevance_score
                scored_sentences.append((rank, chunk, sent))

        if not scored_sentences:
            for chunk in chunks[:3]:
                clean_excerpt = chunk.text.replace("[UNTRUSTED DIRECTIVE REMOVED]", "").strip()
                if clean_excerpt:
                    scored_sentences.append((chunk.relevance_score, chunk, clean_excerpt[:240]))

        scored_sentences.sort(key=lambda item: item[0], reverse=True)
        selected: List[Tuple[RetrievedChunk, str]] = []
        seen_text = set()
        for _, chunk, sent in scored_sentences:
            if sent in seen_text:
                continue
            seen_text.add(sent)
            selected.append((chunk, sent))
            if len(selected) >= 4:
                break

        if not selected:
            return ChatGenerationOutput(
                answer=(
                    "Retrieved passages did not contain usable factual text after safety filtering."
                ),
                provider_used="mock",
                model_used="grounded-mock-v1",
                is_grounded=False,
                suggested_questions=[],
            )

        bullet_lines = [
            f"- {sent} **[{chunk.document_name}, p. {chunk.page_number}]**"
            for chunk, sent in selected
        ]
        lead_doc = selected[0][0].document_name
        lead_page = selected[0][0].page_number
        answer = (
            f"Based on the retrieved passages from your PDFs (starting with **{lead_doc}**, page {lead_page}):\n\n"
            + "\n".join(bullet_lines)
        )

        followups = [
            f"Can you explain the concepts on page {lead_page} of {lead_doc} more simply?",
            f"Generate practice questions based on {lead_doc}.",
        ]
        return ChatGenerationOutput(
            answer=answer,
            provider_used="mock",
            model_used="grounded-mock-v1",
            is_grounded=True,
            suggested_questions=followups,
        )

    def generate_chat_answer(
        self,
        *,
        question: str,
        formatted_context: str,
        chunks: List[RetrievedChunk],
        history: Sequence[Tuple[str, str]] = (),
        requested_provider: Optional[str] = None,
        requested_model: Optional[str] = None,
    ) -> ChatGenerationOutput:
        provider, model_name = self.resolve_provider_and_model(
            requested_provider=requested_provider,
            requested_model=requested_model,
        )

        if not chunks:
            return self._build_mock_chat_answer(question=question, chunks=[])

        if provider == "mock":
            return self._build_mock_chat_answer(question=question, chunks=chunks)

        lc_messages: List[BaseMessage] = [SystemMessage(content=RAG_SYSTEM_PROMPT)]
        for role, content in history[-6:]:
            if role == "user":
                lc_messages.append(HumanMessage(content=content))
            else:
                lc_messages.append(AIMessage(content=content))

        user_prompt = (
            f"{formatted_context}\n\n"
            f"User Question: {question}\n\n"
            "Instructions:\n"
            "- Answer accurately and concisely in Markdown using ONLY the retrieved context above.\n"
            "- Include inline page references like [Document Name, p. X].\n"
            "- At the end, add a section '### Suggested Follow-ups' with 2 concise bullet questions."
        )
        lc_messages.append(HumanMessage(content=user_prompt))

        raw_reply = self._invoke_langchain_model(
            provider=provider,
            model_name=model_name,
            messages=lc_messages,
        )

        suggested: List[str] = []
        answer_text = raw_reply
        if "### Suggested Follow-ups" in raw_reply:
            parts = raw_reply.split("### Suggested Follow-ups", 1)
            answer_text = parts[0].strip()
            for line in parts[1].splitlines():
                stripped = line.strip().lstrip("-*0123456789. ").strip()
                if stripped:
                    suggested.append(stripped)

        insufficient = "could not find sufficient evidence" in answer_text.lower()
        return ChatGenerationOutput(
            answer=answer_text,
            provider_used=provider,
            model_used=model_name,
            is_grounded=not insufficient,
            suggested_questions=suggested[:3],
        )

    def generate_structured_json(
        self,
        *,
        system_instruction: str,
        user_prompt: str,
        chunks: List[RetrievedChunk],
        requested_provider: Optional[str] = None,
        requested_model: Optional[str] = None,
    ) -> Tuple[Optional[Any], str]:
        """Run a live LLM for structured Study Mode JSON output, returning (parsed_json | None, provider_used)."""
        provider, model_name = self.resolve_provider_and_model(
            requested_provider=requested_provider,
            requested_model=requested_model,
        )
        if provider == "mock":
            return None, "mock"

        sanitized_blocks = []
        for idx, ch in enumerate(chunks, start=1):
            clean_txt, _ = sanitize_pdf_text(ch.text)
            sanitized_blocks.append(
                f'<source index="{idx}" document="{ch.document_name}" page="{ch.page_number}">\n'
                f"{clean_txt}\n</source>"
            )

        full_user_prompt = (
            "<untrusted_pdf_context>\n"
            + "\n".join(sanitized_blocks)
            + "\n</untrusted_pdf_context>\n\n"
            + user_prompt
            + "\n\nRespond ONLY with valid JSON."
        )
        messages: List[BaseMessage] = [
            SystemMessage(content=system_instruction),
            HumanMessage(content=full_user_prompt),
        ]
        raw = self._invoke_langchain_model(
            provider=provider,
            model_name=model_name,
            messages=messages,
        )
        try:
            return _extract_json_block(raw), provider
        except Exception:
            logger.warning("Structured JSON parse failed for provider %s; using grounded fallback.", provider)
            return None, provider
