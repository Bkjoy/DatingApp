"""Profile management and media upload endpoints."""

from __future__ import annotations

import json
import uuid
from pathlib import Path
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status

from ..auth_utils import require_current_user
from ..database import UPLOADS_DIR, db_session, log_event, serialize_user
from ..models import ProfileUpdate, QuestionnaireSubmission
from ..questionnaire import QUESTION_IDS, QUESTIONS, SECTIONS

router = APIRouter(prefix="/api", tags=["profiles"])

ALLOWED_IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".gif"}
MAX_UPLOAD_BYTES = 5 * 1024 * 1024  # 5 MB


@router.get("/questionnaire")
def get_questionnaire() -> dict:
    """Return the 26-question compatibility questionnaire schema."""
    return {"sections": SECTIONS, "questions": QUESTIONS}


@router.put("/profiles/me/questionnaire")
def save_questionnaire(payload: QuestionnaireSubmission, current_user: dict = Depends(require_current_user)) -> dict:
    """Save all 26 compatibility questionnaire answers and mark questionnaire complete."""
    missing = [qid for qid in QUESTION_IDS if qid not in payload.answers]
    if missing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Please answer all 26 questions before continuing (missing question #{missing[0]}).",
        )

    cleaned = {qid: payload.answers[qid] for qid in QUESTION_IDS}
    with db_session() as conn:
        conn.execute(
            """
            UPDATE users
            SET questionnaire_answers = ?, questionnaire_completed = 1
            WHERE id = ?
            """,
            (json.dumps(cleaned), current_user["id"]),
        )
        row = conn.execute("SELECT * FROM users WHERE id = ?", (current_user["id"],)).fetchone()
        log_event(conn, current_user["id"], "questionnaire_completed", {})
        return {"user": serialize_user(row, include_private=True)}


@router.put("/profiles/me")
def update_my_profile(payload: ProfileUpdate, current_user: dict = Depends(require_current_user)) -> dict:
    """Update the logged-in user's profile and mark onboarding complete."""
    clean_interests = [item.strip() for item in payload.interests if item.strip()][:8]

    with db_session() as conn:
        conn.execute(
            """
            UPDATE users
            SET name = ?, age = ?, pronouns = ?, gender = ?, looking_for = ?,
                location = ?, occupation = ?, neighborhood = ?, bio = ?, interests = ?,
                profile_completed = 1
            WHERE id = ?
            """,
            (
                payload.name.strip(),
                payload.age,
                payload.pronouns.strip(),
                payload.gender,
                payload.looking_for,
                payload.location.strip(),
                payload.occupation.strip(),
                payload.neighborhood.strip(),
                payload.bio.strip(),
                json.dumps(clean_interests),
                current_user["id"],
            ),
        )
        row = conn.execute("SELECT * FROM users WHERE id = ?", (current_user["id"],)).fetchone()
        log_event(conn, current_user["id"], "profile_updated", {})
        return {"user": serialize_user(row, include_private=True)}


@router.post("/profiles/me/photo")
async def upload_profile_photo(
    file: UploadFile = File(...),
    current_user: dict = Depends(require_current_user),
) -> dict:
    """Upload a profile photo to local storage and update photo_url."""
    ext = Path(file.filename or "").suffix.lower()
    if ext not in ALLOWED_IMAGE_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported image format. Please upload JPG, PNG, WebP, or GIF.",
        )

    content = await file.read()
    if len(content) > MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Image must be 5 MB or smaller.",
        )

    UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
    filename = f"user_{current_user['id']}_{uuid.uuid4().hex[:10]}{ext}"
    dest = UPLOADS_DIR / filename
    dest.write_bytes(content)

    photo_url = f"/uploads/{filename}"
    with db_session() as conn:
        conn.execute("UPDATE users SET photo_url = ? WHERE id = ?", (photo_url, current_user["id"]))
        row = conn.execute("SELECT * FROM users WHERE id = ?", (current_user["id"],)).fetchone()
        log_event(conn, current_user["id"], "photo_uploaded", {"filename": filename})
        return {"photo_url": photo_url, "user": serialize_user(row, include_private=True)}


@router.get("/profiles/{user_id}")
def get_profile(user_id: int, current_user: dict = Depends(require_current_user)) -> dict:
    """Fetch a public profile by ID."""
    with db_session() as conn:
        row = conn.execute(
            "SELECT * FROM users WHERE id = ? AND is_suspended = 0 AND is_admin = 0",
            (user_id,),
        ).fetchone()
        if not row:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Profile not found.")
        return {"profile": serialize_user(row)}
