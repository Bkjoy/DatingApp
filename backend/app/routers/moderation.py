"""Safety reporting and Owner Control Center CRUD, moderation, and site settings endpoints."""

from __future__ import annotations

import json
import uuid
from datetime import datetime, timezone
from pathlib import Path
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status

from ..auth_utils import require_current_user, validate_email_address
from ..config import get_runtime_site_settings
from ..database import UPLOADS_DIR, db_session, log_event, serialize_user
from ..models import AdminUserCreate, AdminUserUpdate, ReportCreate, ReportResolve, SiteSettingsUpdate
from ..owner_auth import hash_password, require_owner
from ..questionnaire import compute_compatibility

router = APIRouter(prefix="/api", tags=["moderation"])

ALLOWED_IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".gif"}
MAX_UPLOAD_BYTES = 5 * 1024 * 1024  # 5 MB


@router.post("/reports")
def create_report(payload: ReportCreate, current_user: dict = Depends(require_current_user)) -> dict:
    """Submit a safety or conduct report against another member."""
    if payload.reported_user_id == current_user["id"]:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Cannot report yourself.")

    with db_session() as conn:
        target = conn.execute("SELECT id FROM users WHERE id = ?", (payload.reported_user_id,)).fetchone()
        if not target:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Reported user not found.")

        cur = conn.execute(
            """
            INSERT INTO reports (reporter_id, reported_user_id, match_id, reason, details)
            VALUES (?, ?, ?, ?, ?)
            """,
            (
                current_user["id"],
                payload.reported_user_id,
                payload.match_id,
                payload.reason.strip(),
                payload.details.strip(),
            ),
        )
        log_event(
            conn,
            current_user["id"],
            "safety_report_submitted",
            {"report_id": cur.lastrowid, "reported_user_id": payload.reported_user_id},
        )
        return {"id": cur.lastrowid, "status": "open"}


@router.get("/admin/overview")
def admin_overview(owner: dict = Depends(require_owner)) -> dict:
    """Return full platform metrics, all members, matches, reports, events, and site settings."""
    with db_session() as conn:
        users_cnt = conn.execute("SELECT COUNT(*) AS c FROM users WHERE is_admin = 0").fetchone()["c"]
        completed_cnt = conn.execute("SELECT COUNT(*) AS c FROM users WHERE is_admin = 0 AND profile_completed = 1").fetchone()["c"]
        suspended_cnt = conn.execute("SELECT COUNT(*) AS c FROM users WHERE is_suspended = 1").fetchone()["c"]
        matches_cnt = conn.execute("SELECT COUNT(*) AS c FROM matches").fetchone()["c"]
        messages_cnt = conn.execute("SELECT COUNT(*) AS c FROM messages").fetchone()["c"]
        open_reports_cnt = conn.execute("SELECT COUNT(*) AS c FROM reports WHERE status = 'open'").fetchone()["c"]

        report_rows = conn.execute(
            """
            SELECT r.*,
                   rep.name AS reporter_name, rep.email AS reporter_email,
                   tgt.name AS reported_name, tgt.email AS reported_email, tgt.is_suspended AS reported_suspended
            FROM reports r
            JOIN users rep ON rep.id = r.reporter_id
            JOIN users tgt ON tgt.id = r.reported_user_id
            ORDER BY CASE WHEN r.status = 'open' THEN 0 ELSE 1 END, r.id DESC
            """
        ).fetchall()

        user_rows = conn.execute(
            """
            SELECT u.*,
                   (SELECT COUNT(*) FROM matches m WHERE m.user1_id = u.id OR m.user2_id = u.id) AS match_count,
                   (SELECT COUNT(*) FROM messages msg WHERE msg.sender_id = u.id) AS message_count
            FROM users u
            WHERE u.is_admin = 0
            ORDER BY u.id DESC
            """
        ).fetchall()

        users_list = []
        for u in user_rows:
            item = serialize_user(u)
            item["match_count"] = u["match_count"]
            item["message_count"] = u["message_count"]
            item["login_password"] = u["login_password"] if "login_password" in u.keys() else ""
            users_list.append(item)

        match_rows = conn.execute(
            """
            SELECT m.id, m.created_at,
                   u1.id AS user1_id, u1.name AS user1_name, u1.email AS user1_email, u1.photo_url AS user1_photo,
                   u2.id AS user2_id, u2.name AS user2_name, u2.email AS user2_email, u2.photo_url AS user2_photo,
                   (SELECT COUNT(*) FROM messages msg WHERE msg.match_id = m.id) AS message_count
            FROM matches m
            JOIN users u1 ON u1.id = m.user1_id
            JOIN users u2 ON u2.id = m.user2_id
            ORDER BY m.id DESC
            """
        ).fetchall()

        event_rows = conn.execute(
            "SELECT id, user_id, event_type, metadata, created_at FROM events ORDER BY id DESC LIMIT 30"
        ).fetchall()

        site_cfg = get_runtime_site_settings(conn)

    return {
        "metrics": {
            "total_members": users_cnt,
            "completed_profiles": completed_cnt,
            "suspended_accounts": suspended_cnt,
            "total_matches": matches_cnt,
            "total_messages": messages_cnt,
            "open_reports": open_reports_cnt,
        },
        "reports": [dict(r) for r in report_rows],
        "users": users_list,
        "matches": [dict(m) for m in match_rows],
        "recent_events": [dict(e) for e in event_rows],
        "site_settings": site_cfg,
    }


@router.post("/admin/users")
def create_user_by_owner(payload: AdminUserCreate, owner: dict = Depends(require_owner)) -> dict:
    """Create a new member profile directly from the Owner Console."""
    email = validate_email_address(payload.email)
    clean_interests = [item.strip() for item in payload.interests if item.strip()][:8]

    with db_session() as conn:
        existing = conn.execute("SELECT id FROM users WHERE email = ?", (email,)).fetchone()
        if existing:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="An account with this email already exists.")

        pw = payload.password.strip()
        if pw and len(pw) < 6:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Password must be at least 6 characters.")
        pw_hash = hash_password(pw) if pw else ""

        cur = conn.execute(
            """
            INSERT INTO users (
                email, password_hash, login_password, name, age, pronouns, gender, looking_for,
                location, occupation, neighborhood, bio, interests, profile_completed
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                email,
                pw_hash,
                pw,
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
                1 if payload.profile_completed else 0,
            ),
        )
        row = conn.execute("SELECT * FROM users WHERE id = ?", (cur.lastrowid,)).fetchone()
        log_event(conn, owner.get("id"), "owner_created_user", {"target_user_id": cur.lastrowid})
        user_out = serialize_user(row)
        user_out["login_password"] = row["login_password"] if "login_password" in row.keys() else ""
        return {"user": user_out}


@router.put("/admin/users/{user_id}")
def update_user_by_owner(user_id: int, payload: AdminUserUpdate, owner: dict = Depends(require_owner)) -> dict:
    """Modify any member's profile fields, status, or email from the Owner Console."""
    clean_interests = [item.strip() for item in payload.interests if item.strip()][:8]

    with db_session() as conn:
        existing = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        if not existing:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Member not found.")

        new_email = validate_email_address(payload.email) if payload.email else existing["email"]
        if new_email != existing["email"]:
            dup = conn.execute("SELECT id FROM users WHERE email = ? AND id != ?", (new_email, user_id)).fetchone()
            if dup:
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Another user already uses that email.")

        pw = payload.password.strip()
        if pw and len(pw) < 6:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Password must be at least 6 characters.")

        conn.execute(
            """
            UPDATE users
            SET email = ?, name = ?, age = ?, pronouns = ?, gender = ?, looking_for = ?,
                location = ?, occupation = ?, neighborhood = ?, bio = ?, interests = ?,
                profile_completed = ?, is_suspended = ?
            WHERE id = ?
            """,
            (
                new_email,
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
                1 if payload.profile_completed else 0,
                1 if payload.is_suspended else 0,
                user_id,
            ),
        )
        if pw:
            conn.execute(
                "UPDATE users SET password_hash = ?, login_password = ? WHERE id = ?",
                (hash_password(pw), pw, user_id),
            )

        if payload.is_suspended:
            conn.execute("DELETE FROM sessions WHERE user_id = ?", (user_id,))

        row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        log_event(conn, owner.get("id"), "owner_updated_user", {"target_user_id": user_id})
        user_out = serialize_user(row)
        user_out["login_password"] = row["login_password"] if "login_password" in row.keys() else ""
        return {"user": user_out}


@router.post("/admin/users/{user_id}/photo")
async def upload_user_photo_by_owner(
    user_id: int,
    file: UploadFile = File(...),
    owner: dict = Depends(require_owner),
) -> dict:
    """Upload or replace any member's profile photo from the Owner Console."""
    ext = Path(file.filename or "").suffix.lower()
    if ext not in ALLOWED_IMAGE_EXTENSIONS:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Unsupported image format.")

    content = await file.read()
    if len(content) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Image must be 5 MB or smaller.")

    with db_session() as conn:
        row = conn.execute("SELECT id FROM users WHERE id = ?", (user_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Member not found.")

        UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
        filename = f"user_{user_id}_{uuid.uuid4().hex[:10]}{ext}"
        (UPLOADS_DIR / filename).write_bytes(content)
        photo_url = f"/uploads/{filename}"

        conn.execute("UPDATE users SET photo_url = ? WHERE id = ?", (photo_url, user_id))
        updated = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        log_event(conn, owner.get("id"), "owner_updated_photo", {"target_user_id": user_id})
        return {"user": serialize_user(updated)}


@router.delete("/admin/users/{user_id}/photo")
def remove_user_photo_by_owner(user_id: int, owner: dict = Depends(require_owner)) -> dict:
    """Clear a member's profile photo."""
    with db_session() as conn:
        row = conn.execute("SELECT id FROM users WHERE id = ?", (user_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Member not found.")
        conn.execute("UPDATE users SET photo_url = '' WHERE id = ?", (user_id,))
        updated = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        log_event(conn, owner.get("id"), "owner_removed_photo", {"target_user_id": user_id})
        return {"user": serialize_user(updated)}


@router.delete("/admin/users/{user_id}")
def delete_user_by_owner(user_id: int, owner: dict = Depends(require_owner)) -> dict:
    """Permanently delete a member and all associated swipes, matches, messages, and reports."""
    with db_session() as conn:
        row = conn.execute("SELECT id, email FROM users WHERE id = ?", (user_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Member not found.")
        conn.execute("DELETE FROM users WHERE id = ?", (user_id,))
        log_event(conn, owner.get("id"), "owner_deleted_user", {"deleted_user_id": user_id, "email": row["email"]})
    return {"ok": True}


@router.post("/admin/users/{user_id}/suspend")
def suspend_user(user_id: int, owner: dict = Depends(require_owner)) -> dict:
    """Suspend a member account and revoke active sessions."""
    with db_session() as conn:
        row = conn.execute("SELECT id FROM users WHERE id = ?", (user_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Member account not found.")
        conn.execute("UPDATE users SET is_suspended = 1 WHERE id = ?", (user_id,))
        conn.execute("DELETE FROM sessions WHERE user_id = ?", (user_id,))
        log_event(conn, owner.get("id"), "user_suspended", {"target_user_id": user_id})
    return {"ok": True}


@router.post("/admin/users/{user_id}/unsuspend")
def unsuspend_user(user_id: int, owner: dict = Depends(require_owner)) -> dict:
    """Restore a previously suspended member account."""
    with db_session() as conn:
        row = conn.execute("SELECT id FROM users WHERE id = ?", (user_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")
        conn.execute("UPDATE users SET is_suspended = 0 WHERE id = ?", (user_id,))
        log_event(conn, owner.get("id"), "user_unsuspended", {"target_user_id": user_id})
    return {"ok": True}


@router.get("/admin/matches/{match_id}/messages")
def inspect_match_messages(match_id: int, owner: dict = Depends(require_owner)) -> dict:
    """Inspect messages inside a specific match conversation."""
    with db_session() as conn:
        rows = conn.execute(
            """
            SELECT m.id, m.match_id, m.sender_id, m.body, m.created_at,
                   u.name AS sender_name, u.email AS sender_email
            FROM messages m
            JOIN users u ON u.id = m.sender_id
            WHERE m.match_id = ?
            ORDER BY m.id ASC
            """,
            (match_id,),
        ).fetchall()
    return {"messages": [dict(r) for r in rows]}


@router.delete("/admin/messages/{message_id}")
def delete_message_by_owner(message_id: int, owner: dict = Depends(require_owner)) -> dict:
    """Delete an individual chat message."""
    with db_session() as conn:
        cur = conn.execute("DELETE FROM messages WHERE id = ?", (message_id,))
        if cur.rowcount == 0:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Message not found.")
        log_event(conn, owner.get("id"), "owner_deleted_message", {"message_id": message_id})
    return {"ok": True}


@router.delete("/admin/matches/{match_id}")
def delete_match_by_owner(match_id: int, owner: dict = Depends(require_owner)) -> dict:
    """Dissolve and delete any match along with its chat history."""
    with db_session() as conn:
        cur = conn.execute("DELETE FROM matches WHERE id = ?", (match_id,))
        if cur.rowcount == 0:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Match not found.")
        log_event(conn, owner.get("id"), "owner_deleted_match", {"match_id": match_id})
    return {"ok": True}


@router.post("/admin/reports/{report_id}/resolve")
def resolve_report(
    report_id: int,
    payload: ReportResolve,
    owner: dict = Depends(require_owner),
) -> dict:
    """Dismiss a safety report or suspend the reported user."""
    now = datetime.now(timezone.utc).isoformat()
    with db_session() as conn:
        report = conn.execute("SELECT * FROM reports WHERE id = ?", (report_id,)).fetchone()
        if not report:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Report not found.")

        new_status = "suspended" if payload.action == "suspend" else "dismissed"
        conn.execute(
            """
            UPDATE reports
            SET status = ?, resolution_note = ?, resolved_at = ?
            WHERE id = ?
            """,
            (new_status, payload.resolution_note.strip(), now, report_id),
        )

        if payload.action == "suspend":
            conn.execute("UPDATE users SET is_suspended = 1 WHERE id = ?", (report["reported_user_id"],))
            conn.execute("DELETE FROM sessions WHERE user_id = ?", (report["reported_user_id"],))

        log_event(
            conn,
            owner.get("id"),
            "report_resolved",
            {"report_id": report_id, "action": payload.action},
        )
    return {"ok": True, "status": new_status}


@router.delete("/admin/reports/{report_id}")
def delete_report_by_owner(report_id: int, owner: dict = Depends(require_owner)) -> dict:
    """Delete a safety report."""
    with db_session() as conn:
        cur = conn.execute("DELETE FROM reports WHERE id = ?", (report_id,))
        if cur.rowcount == 0:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Report not found.")
    return {"ok": True}


@router.put("/admin/settings")
def update_site_settings(payload: SiteSettingsUpdate, owner: dict = Depends(require_owner)) -> dict:
    """Update site-wide settings (app name, tagline, email verification toggle)."""
    updates = {
        "app_name": payload.app_name.strip(),
        "site_tagline": payload.site_tagline.strip(),
        "require_email_verification": "true" if payload.require_email_verification else "false",
    }
    with db_session() as conn:
        for k, v in updates.items():
            conn.execute(
                """
                INSERT INTO site_settings (key, value) VALUES (?, ?)
                ON CONFLICT(key) DO UPDATE SET value = excluded.value
                """,
                (k, v),
            )
        log_event(conn, owner.get("id"), "site_settings_updated", updates)
        return {"site_settings": get_runtime_site_settings(conn)}


@router.get("/admin/compatibility")
def admin_compatibility_matrix(owner: dict = Depends(require_owner)) -> dict:
    """Owner-only endpoint returning compatibility percentages across all users who completed the quiz."""
    with db_session() as conn:
        rows = conn.execute(
            """
            SELECT * FROM users
            WHERE is_admin = 0 AND questionnaire_completed = 1
            ORDER BY id DESC
            """
        ).fetchall()

        match_rows = conn.execute(
            """
            SELECT m.id, m.user1_id, m.user2_id,
                   (SELECT COUNT(DISTINCT msg.sender_id) FROM messages msg WHERE msg.match_id = m.id) AS distinct_senders
            FROM matches m
            """
        ).fetchall()

    match_map: dict[tuple[int, int], bool] = {}
    for m in match_rows:
        u1, u2 = sorted((m["user1_id"], m["user2_id"]))
        match_map[(u1, u2)] = m["distinct_senders"] >= 2

    completed_users = []
    answers_by_id: dict[int, dict] = {}
    for r in rows:
        user_obj = serialize_user(r)
        completed_users.append(user_obj)
        try:
            answers_by_id[r["id"]] = json.loads(r["questionnaire_answers"] or "{}")
        except json.JSONDecodeError:
            answers_by_id[r["id"]] = {}

    pairs = []
    for i in range(len(completed_users)):
        for j in range(i + 1, len(completed_users)):
            ua = completed_users[i]
            ub = completed_users[j]
            compat = compute_compatibility(answers_by_id[ua["id"]], answers_by_id[ub["id"]])
            key = tuple(sorted((ua["id"], ub["id"])))
            pairs.append(
                {
                    "user_a": ua,
                    "user_b": ub,
                    "match_percentage": compat["match_percentage"],
                    "answer_match_percentage": compat["answer_match_percentage"],
                    "exact_matches_count": compat["exact_matches_count"],
                    "matched_highlights": compat["matched_highlights"],
                    "section_scores": compat["section_scores"],
                    "is_matched": key in match_map,
                    "both_messaged": match_map.get(key, False),
                }
            )

    pairs.sort(key=lambda item: (item["match_percentage"], item["exact_matches_count"]), reverse=True)
    return {"completed_users": completed_users, "pairs": pairs}
