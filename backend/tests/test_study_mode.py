from fastapi.testclient import TestClient

from tests.conftest import register_and_get_headers
from tests.pdf_helpers import make_pdf_bytes


def test_study_mode_endpoints_summarize_mcq_flashcards_and_materials(
    client: TestClient,
) -> None:
    headers = register_and_get_headers(client, email="student@example.com")
    pdf_bytes = make_pdf_bytes(
        [
            "Supervised learning trains models using labeled input-output pairs to predict outcomes accurately. "
            "Linear regression estimates continuous numerical targets by minimizing mean squared error.",
            "Decision trees split feature spaces recursively using information gain or Gini impurity metrics. "
            "Cross-validation evaluates generalization performance across multiple validation folds.",
        ]
    )
    up = client.post(
        "/documents/upload",
        headers=headers,
        files=[("files", ("ml_lecture.pdf", pdf_bytes, "application/pdf"))],
    )
    assert up.status_code == 201
    doc_id = up.json()[0]["id"]

    # Summarize modes
    for mode in ["short", "detailed", "chapter_wise", "important_points"]:
        sum_res = client.post(
            "/ai/summarize",
            headers=headers,
            json={"document_ids": [doc_id], "mode": mode},
        )
        assert sum_res.status_code == 200
        body = sum_res.json()
        assert body["mode"] == mode
        assert len(body["source_grounded_points"]) >= 1
        assert len(body["ai_enriched_takeaways"]) >= 1
        assert len(body["citations"]) >= 1

    # MCQs
    mcq_res = client.post(
        "/ai/generate-mcq",
        headers=headers,
        json={"document_ids": [doc_id], "count": 3, "topic": "supervised learning"},
    )
    assert mcq_res.status_code == 200
    mcqs = mcq_res.json()["questions"]
    assert len(mcqs) == 3
    for q in mcqs:
        assert len(q["options"]) == 4
        assert 0 <= q["correct_index"] <= 3
        assert q["source_supported_explanation"]
        assert q["ai_enriched_note"]
        assert q["citation"]["document_name"] == "ml_lecture.pdf"

    # Flashcards
    fc_res = client.post(
        "/ai/generate-flashcards",
        headers=headers,
        json={"document_ids": [doc_id], "count": 3},
    )
    assert fc_res.status_code == 200
    cards = fc_res.json()["flashcards"]
    assert len(cards) == 3
    assert all(c["source_grounded"] is True for c in cards)

    # All Study Material modes
    for m_type in [
        "short_answer",
        "long_answer",
        "key_definitions",
        "important_notes",
        "simple_explanation",
    ]:
        mat_res = client.post(
            "/ai/study-materials",
            headers=headers,
            json={"document_ids": [doc_id], "material_type": m_type, "count": 2},
        )
        assert mat_res.status_code == 200
        items = mat_res.json()["items"]
        assert len(items) == 2
        assert items[0]["source_grounded_facts"]
        assert items[0]["ai_enriched_elaboration"]
