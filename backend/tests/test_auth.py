import logging
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.logging_config import SensitiveDataRedactionFilter
from app.db.models import User


def test_health_endpoint(client: TestClient) -> None:
    response = client.get("/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["app"] == "DocuMind AI"


def test_register_login_me_and_password_hashing(client: TestClient, db_session: Session) -> None:
    reg_res = client.post(
        "/auth/register",
        json={
            "email": "alice@example.com",
            "full_name": "Alice Mercer",
            "password": "StrongPassword123!",
        },
    )
    assert reg_res.status_code == 201
    reg_body = reg_res.json()
    assert "access_token" in reg_body
    assert reg_body["user"]["email"] == "alice@example.com"

    # Password must be hashed in DB, never stored in plaintext
    stored = db_session.scalar(select(User).where(User.email == "alice@example.com"))
    assert stored is not None
    assert stored.hashed_password != "StrongPassword123!"
    assert stored.hashed_password.startswith("$2")

    # Duplicate email fails with 409
    dup_res = client.post(
        "/auth/register",
        json={
            "email": "alice@example.com",
            "full_name": "Alice Clone",
            "password": "StrongPassword123!",
        },
    )
    assert dup_res.status_code == 409

    # Login with valid password succeeds
    login_res = client.post(
        "/auth/login",
        json={"email": "alice@example.com", "password": "StrongPassword123!"},
    )
    assert login_res.status_code == 200
    token = login_res.json()["access_token"]

    # Protected /auth/me succeeds with Bearer token
    me_res = client.get("/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me_res.status_code == 200
    assert me_res.json()["full_name"] == "Alice Mercer"


def test_login_invalid_credentials_and_missing_token(client: TestClient) -> None:
    client.post(
        "/auth/register",
        json={
            "email": "bob@example.com",
            "full_name": "Bob Builder",
            "password": "ValidPassword99",
        },
    )

    bad_login = client.post(
        "/auth/login",
        json={"email": "bob@example.com", "password": "WrongPassword"},
    )
    assert bad_login.status_code == 401

    unauth_me = client.get("/auth/me")
    assert unauth_me.status_code == 401

    tampered = client.get("/auth/me", headers={"Authorization": "Bearer invalid.jwt.token"})
    assert tampered.status_code == 401


def test_logout_revokes_previous_jwt(client: TestClient) -> None:
    reg_res = client.post(
        "/auth/register",
        json={
            "email": "carol@example.com",
            "full_name": "Carol Vance",
            "password": "CarolSecurePassword!",
        },
    )
    token = reg_res.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    assert client.get("/auth/me", headers=headers).status_code == 200

    logout_res = client.post("/auth/logout", headers=headers)
    assert logout_res.status_code == 200

    after_logout = client.get("/auth/me", headers=headers)
    assert after_logout.status_code == 401


def test_logging_redaction_filter() -> None:
    flt = SensitiveDataRedactionFilter()
    record = logging.LogRecord(
        name="test",
        level=logging.INFO,
        pathname=__file__,
        lineno=1,
        msg="Header Bearer secret.jwt.token and key AIzaSyAbCdEfGhIjKlMnOpQrStUvWxYz1234",
        args=(),
        exc_info=None,
    )
    flt.filter(record)
    assert "secret.jwt.token" not in record.msg
    assert "AIzaSyAbCdEfGhIjKlMnOpQrStUvWxYz1234" not in record.msg
    assert "Bearer [REDACTED]" in record.msg
    assert "[REDACTED_GEMINI_KEY]" in record.msg
