"""Authentication, public site config, and email OTP endpoints."""

from __future__ import annotations

import secrets
from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends, Header, HTTPException, status

from ..auth_utils import (
    is_configured_admin,
    require_current_user,
    validate_email_address,
)
from ..config import get_runtime_site_settings
from ..database import db_session, log_event, serialize_user
from ..email_service import send_otp_email
from ..models import LoginRequest, OtpRequest, OtpVerify, RegisterRequest, UserPasswordChange
from ..owner_auth import hash_password, verify_scrypt_hash

router = APIRouter(prefix="/api", tags=["auth"])

MAX_OTP_REQUESTS_PER_15M = 5
MAX_OTP_ATTEMPTS = 5


def _issue_session_for_email(conn, email: str, default_name: str = "", auth_method: str = "otp") -> dict:
    """Create or load the user for an email address and issue a bearer session token."""
    user_row = conn.execute("SELECT * FROM users WHERE email = ?", (email,)).fetchone()
    is_new_user = False
    admin_flag = 1 if is_configured_admin(email) else 0

    if not user_row:
        is_new_user = True
        cursor = conn.execute(
            """
            INSERT INTO users (email, name, age, location, occupation, neighborhood, bio, interests, profile_completed, is_admin)
            VALUES (?, ?, 22, '', '', '', '', '[]', 0, ?)
            """,
            (email, default_name.strip(), admin_flag),
        )
        user_id = int(cursor.lastrowid)
        user_row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
    else:
        user_id = int(user_row["id"])
        if admin_flag and not user_row["is_admin"]:
            conn.execute("UPDATE users SET is_admin = 1 WHERE id = ?", (user_id,))
            user_row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()

    if user_row["is_suspended"]:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="This account has been suspended by moderation.")

    token = secrets.token_urlsafe(32)
    conn.execute("INSERT INTO sessions (token, user_id) VALUES (?, ?)", (token, user_id))
    log_event(conn, user_id, "user_authenticated", {"is_new_user": is_new_user, "method": auth_method})

    return {
        "token": token,
        "is_new_user": is_new_user,
        "user": serialize_user(user_row, include_private=True),
    }


@router.get("/config")
def get_public_config() -> dict:
    """Expose non-secret branding and domain configuration to the web app."""
    with db_session() as conn:
        return get_runtime_site_settings(conn)


@router.post("/auth/register")
def register_with_password(payload: RegisterRequest) -> dict:
    """Create a new account with email and chosen password (or set password on legacy passwordless account)."""
    email = validate_email_address(payload.email)
    pw = payload.password.strip()
    if len(pw) < 6:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Password must be at least 6 characters.")

    pw_hash = hash_password(pw)
    admin_flag = 1 if is_configured_admin(email) else 0

    with db_session() as conn:
        existing = conn.execute("SELECT * FROM users WHERE email = ?", (email,)).fetchone()
        if existing:
            if existing["password_hash"]:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="An account with this email already exists. Please sign in with your password.",
                )
            conn.execute(
                "UPDATE users SET password_hash = ?, login_password = ?, name = CASE WHEN name = '' THEN ? ELSE name END WHERE id = ?",
                (pw_hash, pw, payload.name.strip(), existing["id"]),
            )
            return _issue_session_for_email(conn, email, default_name=payload.name, auth_method="register")

        cursor = conn.execute(
            """
            INSERT INTO users (email, password_hash, login_password, name, age, location, occupation, neighborhood, bio, interests, profile_completed, is_admin)
            VALUES (?, ?, ?, ?, 22, '', '', '', '', '[]', 0, ?)
            """,
            (email, pw_hash, pw, payload.name.strip(), admin_flag),
        )
        user_id = int(cursor.lastrowid)
        user_row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        token = secrets.token_urlsafe(32)
        conn.execute("INSERT INTO sessions (token, user_id) VALUES (?, ?)", (token, user_id))
        log_event(conn, user_id, "user_registered", {"method": "password"})
        return {
            "token": token,
            "is_new_user": True,
            "user": serialize_user(user_row, include_private=True),
        }


@router.post("/auth/login")
def login_with_password(payload: LoginRequest) -> dict:
    """Sign in using email and chosen login password."""
    email = validate_email_address(payload.email)
    with db_session() as conn:
        user_row = conn.execute("SELECT * FROM users WHERE email = ?", (email,)).fetchone()
        if not user_row:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password.")

        if not user_row["password_hash"]:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="This account does not have a password yet. Switch to Create Account to set one.",
            )

        if not verify_scrypt_hash(payload.password, user_row["password_hash"]):
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password.")

        return _issue_session_for_email(conn, email, auth_method="password")


@router.post("/auth/change-password")
def change_my_password(payload: UserPasswordChange, current_user: dict = Depends(require_current_user)) -> dict:
    """Allow a logged-in member to update their login password."""
    new_pw = payload.new_password.strip()
    if len(new_pw) < 6:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="New password must be at least 6 characters.")

    with db_session() as conn:
        row = conn.execute("SELECT password_hash FROM users WHERE id = ?", (current_user["id"],)).fetchone()
        if row and row["password_hash"] and not verify_scrypt_hash(payload.current_password, row["password_hash"]):
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Current password is incorrect.")
        conn.execute(
            "UPDATE users SET password_hash = ?, login_password = ? WHERE id = ?",
            (hash_password(new_pw), new_pw, current_user["id"]),
        )
        log_event(conn, current_user["id"], "user_password_changed", {})
    return {"ok": True}


@router.post("/auth/request-otp")
def request_otp(payload: OtpRequest) -> dict:
    """Generate and deliver a 6-digit OTP to an email address."""
    email = validate_email_address(payload.email)
    now = datetime.now(timezone.utc)
    window_start = (now - timedelta(minutes=15)).isoformat()
    expires_at = (now + timedelta(minutes=10)).isoformat()
    code = f"{secrets.randbelow(900000) + 100000}"

    with db_session() as conn:
        recent_count = conn.execute(
            "SELECT COUNT(*) AS cnt FROM otp_codes WHERE email = ? AND created_at >= ?",
            (email, window_start),
        ).fetchone()["cnt"]
        if recent_count >= MAX_OTP_REQUESTS_PER_15M:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Too many verification requests. Please wait a few minutes before trying again.",
            )

        conn.execute("UPDATE otp_codes SET used = 1 WHERE email = ? AND used = 0", (email,))
        conn.execute(
            "INSERT INTO otp_codes (email, code, expires_at, created_at) VALUES (?, ?, ?, ?)",
            (email, code, expires_at, now.isoformat()),
        )

        try:
            delivered = send_otp_email(email, code)
        except RuntimeError as exc:
            raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
        except Exception as exc:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Failed to send verification email. Check SMTP settings.",
            ) from exc

        log_event(conn, None, "otp_requested", {"email": email, "smtp_delivered": delivered})

    return {
        "message": (
            f"We sent a 6-digit verification code to {email}."
            if delivered
            else f"Verification code generated for {email}. Check server logs until SMTP is configured."
        ),
        "email": email,
        "expires_in_minutes": 10,
    }


@router.post("/auth/verify-otp")
def verify_otp(payload: OtpVerify) -> dict:
    """Verify the OTP code, register or load the account, and issue a session token."""
    email = validate_email_address(payload.email)
    code = payload.code.strip()

    with db_session() as conn:
        otp_row = conn.execute(
            """
            SELECT * FROM otp_codes
            WHERE email = ? AND used = 0
            ORDER BY id DESC LIMIT 1
            """,
            (email,),
        ).fetchone()

        if not otp_row:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No active verification code found. Request a new one.")

        expires_at = datetime.fromisoformat(otp_row["expires_at"])
        if datetime.now(timezone.utc) > expires_at:
            conn.execute("UPDATE otp_codes SET used = 1 WHERE id = ?", (otp_row["id"],))
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Verification code expired. Request a new one.")

        if otp_row["attempts"] >= MAX_OTP_ATTEMPTS:
            conn.execute("UPDATE otp_codes SET used = 1 WHERE id = ?", (otp_row["id"],))
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Too many incorrect attempts. Request a new code.")

        if otp_row["code"] != code:
            conn.execute("UPDATE otp_codes SET attempts = attempts + 1 WHERE id = ?", (otp_row["id"],))
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid verification code.")

        conn.execute("UPDATE otp_codes SET used = 1 WHERE id = ?", (otp_row["id"],))
        return _issue_session_for_email(conn, email, auth_method="otp")


@router.get("/auth/me")
def get_me(current_user: dict = Depends(require_current_user)) -> dict:
    """Return the currently authenticated user's profile."""
    return {"user": current_user}


@router.post("/auth/logout")
def logout(authorization: str | None = Header(default=None)) -> dict:
    """Revoke the current bearer session token."""
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization.split(" ", 1)[1].strip()
        with db_session() as conn:
            conn.execute("DELETE FROM sessions WHERE token = ?", (token,))
    return {"ok": True}
