from pathlib import Path

from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import inspect, create_engine

from tests.conftest import register_and_get_headers


def test_alembic_initial_migration_creates_all_eight_tables(tmp_path: Path, monkeypatch) -> None:
    db_file = tmp_path / "alembic_test.db"
    db_url = f"sqlite:///{db_file.as_posix()}"
    monkeypatch.setenv("DATABASE_URL", db_url)

    from app.core.config import get_settings
    get_settings.cache_clear()

    alembic_cfg = Config("alembic.ini")
    alembic_cfg.set_main_option("sqlalchemy.url", db_url)
    command.upgrade(alembic_cfg, "head")

    engine = create_engine(db_url)
    tables = set(inspect(engine).get_table_names())
    engine.dispose()

    expected_tables = {
        "users",
        "user_settings",
        "documents",
        "document_processing_jobs",
        "conversations",
        "messages",
        "chat_citations",
        "feedback",
    }
    assert expected_tables.issubset(tables)


def test_user_settings_and_dashboard_stats(client: TestClient) -> None:
    headers = register_and_get_headers(client, email="settings@example.com")

    get_res = client.get("/settings", headers=headers)
    assert get_res.status_code == 200
    assert get_res.json()["top_k"] == 5

    put_res = client.put(
        "/settings",
        headers=headers,
        json={"top_k": 8, "theme": "dark", "ocr_enabled": True, "chunk_size": 1000, "chunk_overlap": 150},
    )
    assert put_res.status_code == 200
    assert put_res.json()["top_k"] == 8
    assert put_res.json()["theme"] == "dark"
    assert put_res.json()["ocr_enabled"] is True

    # Invalid overlap >= chunk_size rejected
    bad_put = client.put(
        "/settings",
        headers=headers,
        json={"chunk_size": 500, "chunk_overlap": 500},
    )
    assert bad_put.status_code == 422

    dash_res = client.get("/dashboard/stats", headers=headers)
    assert dash_res.status_code == 200
    dash = dash_res.json()
    assert dash["total_documents"] == 0
    assert dash["total_conversations"] == 0
    assert len(dash["activity_series"]) == 7
