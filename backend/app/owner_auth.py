"""Password-protected Owner authentication and session verification."""

from __future__ import annotations

import hashlib
import hmac
import os
import secrets
import sqlite3
from fastapi import Header, HTTPException, status

from .database import db_session, serialize_user


def hash_password(password: str) -> str:
    """Hash a password using scrypt with a random 16-byte salt."""
    salt = secrets.token_bytes(16)
    digest = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=16384, r=8, p=1)
    return f"scrypt${salt.hex()}${digest.hex()}"


def verify_scrypt_hash(password: str, stored_hash: str) -> bool:
    """Verify a password against a stored scrypt$<salt>$<hash> string."""
    try:
        scheme, salt_hex, hash_hex = stored_hash.split("$", 2)
        if scheme != "scrypt":
            return False
        salt = bytes.fromhex(salt_hex)
        expected = bytes.fromhex(hash_hex)
        actual = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=16384, r=8, p=1)
        return hmac.compare_digest(actual, expected)
    except Exception:
        return False


def is_owner_password_configured(conn: sqlite3.Connection) -> bool:
    """Return True if an owner password exists in DB or OWNER_PASSWORD env var."""
    row = conn.execute("SELECT password_hash FROM owner_auth WHERE id = 1").fetchone()
    if row and row["password_hash"]:
        return True
    return bool(os.getenv("OWNER_PASSWORD", "").strip())


def verify_owner_password(conn: sqlite3.Connection, password: str) -> bool:
    """Validate an owner password against the DB hash or OWNER_PASSWORD env fallback."""
    row = conn.execute("SELECT password_hash FROM owner_auth WHERE id = 1").fetchone()
    if row and row["password_hash"]:
        return verify_scrypt_hash(password, row["password_hash"])

    env_pw = os.getenv("OWNER_PASSWORD", "").strip()
    if env_pw:
        return hmac.compare_digest(password.encode("utf-8"), env_pw.encode("utf-8"))
    return False


def set_owner_password(conn: sqlite3.Connection, password: str) -> None:
    """Store a salted scrypt hash of the owner password in SQLite."""
    pw_hash = hash_password(password)
    conn.execute(
        """
        INSERT INTO owner_auth (id, password_hash, updated_at)
        VALUES (1, ?, datetime('now'))
        ON CONFLICT(id) DO UPDATE SET password_hash = excluded.password_hash, updated_at = datetime('now')
        """,
        (pw_hash,),
    )


def require_owner(authorization: str | None = Header(default=None)) -> dict:
    """FastAPI dependency requiring a valid Owner session token (or admin user token)."""
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Owner authentication required.")
    token = authorization.split(" ", 1)[1].strip()
    if not token:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Missing owner token.")

    with db_session() as conn:
        owner_row = conn.execute("SELECT token FROM owner_sessions WHERE token = ?", (token,)).fetchone()
        if owner_row:
            return {"role": "owner", "id": None}

        admin_row = conn.execute(
            """
            SELECT u.*
            FROM sessions s
            JOIN users u ON u.id = s.user_id
            WHERE s.token = ? AND u.is_admin = 1 AND u.is_suspended = 0
            """,
            (token,),
        ).fetchone()
        if admin_row:
            user = serialize_user(admin_row)
            return {"role": "admin", "id": user["id"]}

    raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired owner session.")
