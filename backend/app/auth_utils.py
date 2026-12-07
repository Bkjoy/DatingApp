"""Authentication helpers for email validation, admin roles, and bearer sessions."""

from __future__ import annotations

import re
import sqlite3
from fastapi import Header, HTTPException, status

from .config import load_settings
from .database import db_session, serialize_user

EMAIL_RE = re.compile(r"^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$")


def validate_email_address(email: str) -> str:
    """Validate an email address, enforcing ALLOWED_EMAIL_DOMAINS only if configured."""
    cleaned = email.strip().lower()
    if not EMAIL_RE.match(cleaned):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please enter a valid email address.",
        )

    settings = load_settings()
    domain = cleaned.split("@", 1)[1]

    if settings.allowed_email_domains:
        allowed = any(domain == d or domain.endswith(f".{d}") for d in settings.allowed_email_domains)
        if not allowed:
            domains_label = ", ".join(settings.allowed_email_domains)
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Please sign in with an approved email domain ({domains_label}).",
            )

    return cleaned


def is_configured_admin(email: str) -> bool:
    """Check whether an email is configured as an admin in ADMIN_EMAILS."""
    settings = load_settings()
    return email.strip().lower() in settings.admin_emails


def get_user_by_token(conn: sqlite3.Connection, token: str) -> dict | None:
    """Look up an active user by bearer session token."""
    row = conn.execute(
        """
        SELECT u.*
        FROM sessions s
        JOIN users u ON u.id = s.user_id
        WHERE s.token = ?
        """,
        (token,),
    ).fetchone()
    if not row:
        return None
    return serialize_user(row, include_private=True)


def require_current_user(authorization: str | None = Header(default=None)) -> dict:
    """FastAPI dependency that resolves the authenticated, non-suspended user."""
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required.")
    token = authorization.split(" ", 1)[1].strip()
    if not token:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Missing session token.")

    with db_session() as conn:
        user = get_user_by_token(conn, token)
        if not user:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired session.")
        if user["is_suspended"]:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Your account has been suspended by moderation.")
        return user


def require_admin_user(authorization: str | None = Header(default=None)) -> dict:
    """FastAPI dependency restricting access to moderation admins."""
    user = require_current_user(authorization)
    if not user["is_admin"]:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Admin moderation access required.")
    return user
