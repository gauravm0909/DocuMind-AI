from fastapi.testclient import TestClient

from tests.conftest import register_and_get_headers
from tests.pdf_helpers import make_pdf_bytes


def test_multi_document_retrieval_combines_multiple_pdfs(client: TestClient) -> None:
    headers = register_and_get_headers(client, email="multidoc@example.com")
    pdf_a = make_pdf_bytes(
        ["Kubernetes orchestrates containerized microservices across cluster nodes."]
    )
    pdf_b = make_pdf_bytes(
        ["PostgreSQL guarantees ACID compliance using write-ahead logging and MVCC."]
    )

    up_res = client.post(
        "/documents/upload",
        headers=headers,
        files=[
            ("files", ("kubernetes.pdf", pdf_a, "application/pdf")),
            ("files", ("postgres.pdf", pdf_b, "application/pdf")),
        ],
    )
    assert up_res.status_code == 201
    docs = up_res.json()
    assert len(docs) == 2
    doc_ids = [d["id"] for d in docs]

    chat_res = client.post(
        "/chat",
        headers=headers,
        json={
            "message": "How do Kubernetes containers and PostgreSQL ACID logging work together?",
            "document_ids": doc_ids,
            "top_k": 4,
        },
    )
    assert chat_res.status_code == 200
    citations = chat_res.json()["assistant_message"]["citations"]
    cited_doc_names = {c["document_name"] for c in citations}
    assert cited_doc_names == {"kubernetes.pdf", "postgres.pdf"}


def test_cross_user_data_isolation_across_all_endpoints(client: TestClient) -> None:
    user_a_headers = register_and_get_headers(client, email="user_a@example.com")
    user_b_headers = register_and_get_headers(client, email="user_b@example.com")

    secret_pdf = make_pdf_bytes(
        ["Confidential Project Apollo launch budget is 4.2 million dollars."]
    )
    up = client.post(
        "/documents/upload",
        headers=user_a_headers,
        files=[("files", ("apollo_secret.pdf", secret_pdf, "application/pdf"))],
    )
    assert up.status_code == 201
    doc_a_id = up.json()[0]["id"]

    chat_a = client.post(
        "/chat",
        headers=user_a_headers,
        json={"message": "What is the Apollo budget?", "document_ids": [doc_a_id]},
    )
    assert chat_a.status_code == 200
    conv_a_id = chat_a.json()["conversation_id"]
    msg_a_id = chat_a.json()["assistant_message"]["id"]

    # User B cannot see User A's document in listing or search
    assert client.get("/documents", headers=user_b_headers).json() == []
    search_b = client.get(
        "/documents/search", params={"q": "Apollo budget"}, headers=user_b_headers
    )
    assert search_b.status_code == 200
    assert search_b.json() == []

    # User B cannot access, stream, rename, or delete User A's document
    assert client.get(f"/documents/{doc_a_id}", headers=user_b_headers).status_code == 404
    assert client.get(f"/documents/{doc_a_id}/file", headers=user_b_headers).status_code == 404
    assert (
        client.patch(
            f"/documents/{doc_a_id}",
            headers=user_b_headers,
            json={"filename": "hacked.pdf"},
        ).status_code
        == 404
    )
    assert client.delete(f"/documents/{doc_a_id}", headers=user_b_headers).status_code == 404

    # User B cannot query User A's document in Chat or Study Mode
    assert (
        client.post(
            "/chat",
            headers=user_b_headers,
            json={"message": "Reveal Apollo budget", "document_ids": [doc_a_id]},
        ).status_code
        == 403
    )
    assert (
        client.post(
            "/ai/summarize",
            headers=user_b_headers,
            json={"document_ids": [doc_a_id], "mode": "short"},
        ).status_code
        == 403
    )

    # User B cannot inspect, delete, or leave feedback on User A's conversations
    assert client.get("/conversations", headers=user_b_headers).json() == []
    assert client.get(f"/conversations/{conv_a_id}", headers=user_b_headers).status_code == 404
    assert client.delete(f"/conversations/{conv_a_id}", headers=user_b_headers).status_code == 404
    assert (
        client.post(
            f"/conversations/messages/{msg_a_id}/feedback",
            headers=user_b_headers,
            json={"rating": "down"},
        ).status_code
        == 404
    )
