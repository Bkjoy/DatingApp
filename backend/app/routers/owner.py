"""Dedicated password-protected Owner authentication endpoints."""

from __future__ import annotations

import secrets
from fastapi import APIRouter, Depends, Header, HTTPException, status

from ..database import db_session, log_event
from ..models import OwnerPasswordChange, OwnerPasswordRequest
from ..owner_auth import (
    is_owner_password_configured,
    require_owner,
    set_owner_password,
    verify_owner_password,
)

router = APIRouter(prefix="/api/owner", tags=["owner"])


@router.get("/status")
def owner_status() -> dict:
    """Check whether an owner password has already been configured."""
    with db_session() as conn:
        return {"password_configured": is_owner_password_configured(conn)}


@router.post("/setup")
def setup_owner_password(payload: OwnerPasswordRequest) -> dict:
    """One-time setup to choose the owner password when none is configured yet."""
    password = payload.password.strip()
    if len(password) < 6:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Password must be at least 6 characters.")

    with db_session() as conn:
        if is_owner_password_configured(conn):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Owner password is already configured. Please log in instead.",
            )
        set_owner_password(conn, password)
        token = secrets.token_urlsafe(36)
        conn.execute("INSERT INTO owner_sessions (token) VALUES (?)", (token,))
        log_event(conn, None, "owner_password_configured", {})
        return {"token": token}


@router.post("/login")
def owner_login(payload: OwnerPasswordRequest) -> dict:
    """Authenticate exclusively using the owner's chosen password."""
    with db_session() as conn:
        if not is_owner_password_configured(conn):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Owner password is not set yet. Complete initial setup first.",
            )
        if not verify_owner_password(conn, payload.password):
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Incorrect owner password.")

        token = secrets.token_urlsafe(36)
        conn.execute("INSERT INTO owner_sessions (token) VALUES (?)", (token,))
        log_event(conn, None, "owner_authenticated", {})
        return {"token": token}


@router.get("/me")
def owner_me(owner: dict = Depends(require_owner)) -> dict:
    """Verify the current owner session token."""
    return {"authenticated": True, "role": owner["role"]}


@router.post("/logout")
def owner_logout(authorization: str | None = Header(default=None)) -> dict:
    """Invalidate the current owner session token."""
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization.split(" ", 1)[1].strip()
        with db_session() as conn:
            conn.execute("DELETE FROM owner_sessions WHERE token = ?", (token,))
    return {"ok": True}


@router.post("/change-password")
def change_owner_password(payload: OwnerPasswordChange, owner: dict = Depends(require_owner)) -> dict:
    """Update the owner password after verifying the current password."""
    new_pw = payload.new_password.strip()
    if len(new_pw) < 6:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="New password must be at least 6 characters.")

    with db_session() as conn:
        if not verify_owner_password(conn, payload.current_password):
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Current password is incorrect.")
        set_owner_password(conn, new_pw)
        log_event(conn, None, "owner_password_changed", {})
    return {"ok": True}
