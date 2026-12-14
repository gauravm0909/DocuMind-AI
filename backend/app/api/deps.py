from typing import List

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
import jwt
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import decode_access_token
from app.db.models import Document, User
from app.db.session import get_db

bearer_scheme = HTTPBearer(auto_error=False)


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    """Validate Bearer JWT, confirm user is active in DB, and enforce token_version revocation."""
    if not credentials or credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication credentials were not provided.",
        )

    try:
        payload = decode_access_token(credentials.credentials)
        user_id = payload.get("sub")
        token_version = payload.get("ver")
    except jwt.PyJWTError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired authentication token.",
        )

    if not user_id or token_version is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Malformed authentication token.",
        )

    user = db.get(User, str(user_id))
    if not user or not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User account not found or inactive.",
        )

    if user.token_version != int(token_version):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session has been logged out or revoked. Please sign in again.",
        )

    return user


def get_owned_document(
    document_id: str,
    user: User,
    db: Session,
) -> Document:
    """Return a document only if it exists and belongs to the authenticated user."""
    doc = db.get(Document, document_id)
    if not doc or doc.user_id != user.id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Document not found.",
        )
    return doc


def get_owned_ready_documents(
    document_ids: List[str],
    user: User,
    db: Session,
) -> List[Document]:
    """Verify every requested document is owned by the user and ready for RAG retrieval."""
    unique_ids = list(dict.fromkeys(document_ids))
    if not unique_ids:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="At least one document ID must be selected.",
        )

    docs = list(
        db.scalars(
            select(Document).where(
                Document.id.in_(unique_ids),
                Document.user_id == user.id,
            )
        ).all()
    )
    if len(docs) != len(unique_ids):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="One or more requested documents do not exist or belong to another user.",
        )

    not_ready = [d.filename for d in docs if d.status != "ready"]
    if not_ready:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Document(s) not ready for retrieval: {', '.join(not_ready)}",
        )

    return docs
