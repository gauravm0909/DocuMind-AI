from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.services.llm_provider import LLMProviderService
from tests.conftest import register_and_get_headers
from tests.pdf_helpers import make_pdf_bytes


def test_rag_chat_citations_history_regenerate_and_feedback(client: TestClient) -> None:
    headers = register_and_get_headers(client, email="raguser@example.com")
    pdf_bytes = make_pdf_bytes(
        [
            "Photosynthesis converts solar energy into chemical energy inside plant chloroplasts.",
            "The Calvin cycle uses ATP and NADPH to fix carbon dioxide into glucose molecules.",
        ]
    )
    up = client.post(
        "/documents/upload",
        headers=headers,
        files=[("files", ("biology_notes.pdf", pdf_bytes, "application/pdf"))],
    )
    assert up.status_code == 201
    doc_id = up.json()[0]["id"]

    # Turn 1: Grounded answer with page citations
    chat_res = client.post(
        "/chat",
        headers=headers,
        json={
            "message": "How does the Calvin cycle fix carbon dioxide?",
            "document_ids": [doc_id],
        },
    )
    assert chat_res.status_code == 200, chat_res.text
    body = chat_res.json()
    conv_id = body["conversation_id"]
    assistant_msg = body["assistant_message"]
    assert assistant_msg["is_grounded"] is True
    assert len(assistant_msg["citations"]) >= 1
    assert any(c["page_number"] == 2 for c in assistant_msg["citations"])
    assert "biology_notes.pdf" in assistant_msg["content"]

    # Turn 2: Multi-turn follow-up in same conversation
    turn2 = client.post(
        "/chat",
        headers=headers,
        json={
            "message": "Where does solar conversion occur?",
            "conversation_id": conv_id,
            "document_ids": [doc_id],
        },
    )
    assert turn2.status_code == 200
    assert turn2.json()["conversation_id"] == conv_id

    # Feedback upsert
    fb_res = client.post(
        f"/conversations/messages/{assistant_msg['id']}/feedback",
        headers=headers,
        json={"rating": "up", "comment": "Accurate citation"},
    )
    assert fb_res.status_code == 200

    # Regenerate answer cleanly
    regen_res = client.post(
        "/chat",
        headers=headers,
        json={
            "message": "How does the Calvin cycle fix carbon dioxide?",
            "conversation_id": conv_id,
            "document_ids": [doc_id],
            "regenerate_from_message_id": assistant_msg["id"],
        },
    )
    assert regen_res.status_code == 200
    assert regen_res.json()["assistant_message"]["id"] == assistant_msg["id"]

    # Conversation list & detail
    list_res = client.get("/conversations", headers=headers)
    assert list_res.status_code == 200
    assert len(list_res.json()) == 1
    assert list_res.json()[0]["message_count"] == 4

    detail_res = client.get(f"/conversations/{conv_id}", headers=headers)
    assert detail_res.status_code == 200
    msgs = detail_res.json()["messages"]
    assert len(msgs) == 4
    assert any(m["user_feedback"] == "up" for m in msgs)

    # Delete conversation
    del_res = client.delete(f"/conversations/{conv_id}", headers=headers)
    assert del_res.status_code == 200
    assert client.get(f"/conversations/{conv_id}", headers=headers).status_code == 404


def test_rag_states_when_evidence_is_absent(client: TestClient) -> None:
    headers = register_and_get_headers(client, email="ungrounded@example.com")
    # Strict relevance threshold so completely unrelated query yields zero hits
    client.put("/settings", headers=headers, json={"min_relevance_score": 0.65})

    pdf_bytes = make_pdf_bytes(["FastAPI builds asynchronous Python REST web services."])
    up = client.post(
        "/documents/upload",
        headers=headers,
        files=[("files", ("fastapi.pdf", pdf_bytes, "application/pdf"))],
    )
    doc_id = up.json()[0]["id"]

    chat_res = client.post(
        "/chat",
        headers=headers,
        json={
            "message": "What is the recipe for chocolate lava cake?",
            "document_ids": [doc_id],
        },
    )
    assert chat_res.status_code == 200
    assistant_msg = chat_res.json()["assistant_message"]
    assert assistant_msg["is_grounded"] is False
    assert assistant_msg["citations"] == []
    assert "could not find sufficient evidence" in assistant_msg["content"].lower()


def test_live_gemini_and_claude_provider_invocation_path(
    client: TestClient, monkeypatch
) -> None:
    monkeypatch.setenv("GEMINI_API_KEY", "test-gemini-key-placeholder")
    monkeypatch.setenv("ANTHROPIC_API_KEY", "test-claude-key-placeholder")
    get_settings.cache_clear()

    invoked_providers = []

    def fake_invoke(self, *, provider, model_name, messages):
        invoked_providers.append((provider, model_name, len(messages)))
        return (
            "Transformers use scaled dot-product attention [paper.pdf, p. 1].\n\n"
            "### Suggested Follow-ups\n"
            "- What is multi-head attention?\n"
            "- How are positional encodings added?"
        )

    monkeypatch.setattr(LLMProviderService, "_invoke_langchain_model", fake_invoke)

    headers = register_and_get_headers(client, email="providers@example.com")
    pdf_bytes = make_pdf_bytes(["Transformers rely on scaled dot-product self-attention."])
    up = client.post(
        "/documents/upload",
        headers=headers,
        files=[("files", ("paper.pdf", pdf_bytes, "application/pdf"))],
    )
    doc_id = up.json()[0]["id"]

    gemini_res = client.post(
        "/chat",
        headers=headers,
        json={"message": "What attention mechanism do transformers use?", "document_ids": [doc_id], "llm_provider": "gemini"},
    )
    assert gemini_res.status_code == 200
    assert gemini_res.json()["assistant_message"]["provider_used"] == "gemini"
    assert len(gemini_res.json()["assistant_message"]["suggested_questions"]) == 2

    claude_res = client.post(
        "/chat",
        headers=headers,
        json={"message": "Explain scaled dot-product attention.", "document_ids": [doc_id], "llm_provider": "claude"},
    )
    assert claude_res.status_code == 200
    assert claude_res.json()["assistant_message"]["provider_used"] == "claude"
    assert [p[0] for p in invoked_providers] == ["gemini", "claude"]
