"""Discovery, mutual matching, swipes, and blocking."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, status

from ..auth_utils import require_current_user
from ..database import db_session, log_event, serialize_user
from ..models import SwipeRequest
from ..questionnaire import compute_compatibility
from .notifications import notification_manager

router = APIRouter(prefix="/api", tags=["matching"])

LOOKING_FOR_GENDER_MAP = {
    "women": {"woman"},
    "men": {"man"},
    "nonbinary": {"nonbinary"},
}


def _matches_preference(viewer: dict, candidate: dict) -> bool:
    """Check whether a candidate matches the viewer's looking_for preference."""
    pref = viewer.get("looking_for", "everyone")
    if pref == "everyone":
        return True
    allowed_genders = LOOKING_FOR_GENDER_MAP.get(pref)
    if not allowed_genders:
        return True
    return candidate.get("gender") in allowed_genders


def _score_candidate(current_user: dict, candidate: dict) -> tuple[int, list[str]]:
    """Rank candidates by shared interests, same location, and profile completeness."""
    my_interests = {i.lower() for i in current_user.get("interests", [])}
    their_interests = candidate.get("interests", [])
    shared = [i for i in their_interests if i.lower() in my_interests]

    score = len(shared) * 10
    if current_user.get("location") and candidate.get("location", "").lower() == current_user.get("location", "").lower():
        score += 15
    if candidate.get("photo_url"):
        score += 5
    return score, shared


@router.get("/discover")
def discover_profiles(
    location: str | None = Query(default=None),
    min_age: int | None = Query(default=None, ge=18, le=99),
    max_age: int | None = Query(default=None, ge=18, le=99),
    search: str | None = Query(default=None),
    current_user: dict = Depends(require_current_user),
) -> dict:
    """Return unswiped, completed, active member profiles ranked for the current user."""
    uid = current_user["id"]
    with db_session() as conn:
        rows = conn.execute(
            """
            SELECT u.*,
                   in_s.direction AS liked_you_direction
            FROM users u
            LEFT JOIN swipes in_s ON in_s.swiper_id = u.id
                AND in_s.target_id = ?
                AND in_s.direction IN ('like', 'superlike')
            WHERE u.id != ?
              AND u.is_admin = 0
              AND u.is_suspended = 0
              AND u.profile_completed = 1
              AND NOT EXISTS (
                  SELECT 1 FROM swipes s
                  WHERE s.swiper_id = ? AND s.target_id = u.id
              )
              AND NOT EXISTS (
                  SELECT 1 FROM blocks b
                  WHERE (b.blocker_id = ? AND b.blocked_id = u.id)
                     OR (b.blocker_id = u.id AND b.blocked_id = ?)
              )
            """,
            (uid, uid, uid, uid, uid),
        ).fetchall()

        location_rows = conn.execute(
            "SELECT DISTINCT location FROM users WHERE is_admin = 0 AND is_suspended = 0 AND profile_completed = 1 AND location != '' ORDER BY location ASC"
        ).fetchall()
        likes_received_cnt = conn.execute(
            """
            SELECT COUNT(*) AS cnt
            FROM swipes s
            JOIN users u ON u.id = s.swiper_id
            WHERE s.target_id = ?
              AND s.direction IN ('like', 'superlike')
              AND u.is_suspended = 0
              AND NOT EXISTS (
                  SELECT 1 FROM swipes my_s WHERE my_s.swiper_id = ? AND my_s.target_id = s.swiper_id
              )
            """,
            (uid, uid),
        ).fetchone()["cnt"]

    candidates = []
    location_filter = location.strip().lower() if location else ""
    search_filter = search.strip().lower() if search else ""

    for row in rows:
        profile = serialize_user(row)
        if not _matches_preference(current_user, profile):
            continue
        if location_filter and location_filter != "all" and location_filter not in profile["location"].lower():
            continue
        if min_age and profile["age"] < min_age:
            continue
        if max_age and profile["age"] > max_age:
            continue
        if search_filter:
            haystack = " ".join(
                [
                    profile["name"],
                    profile["location"],
                    profile["occupation"],
                    profile["neighborhood"],
                    profile["bio"],
                    " ".join(profile["interests"]),
                ]
            ).lower()
            if search_filter not in haystack:
                continue

        score, shared = _score_candidate(current_user, profile)
        compat = compute_compatibility(
            current_user.get("questionnaire_answers", {}),
            profile.get("questionnaire_answers", {}),
        )
        profile["compatibility_score"] = score + compat["match_percentage"]
        profile["shared_interests"] = shared
        profile["match_percentage"] = compat["match_percentage"]
        profile["exact_matches_count"] = compat["exact_matches_count"]
        profile["matched_highlights"] = compat["matched_highlights"]
        profile["section_scores"] = compat["section_scores"]
        profile["liked_you"] = row["liked_you_direction"] in {"like", "superlike"}
        profile["liked_you_direction"] = row["liked_you_direction"]
        candidates.append(profile)

    candidates.sort(key=lambda item: (item["match_percentage"], item["compatibility_score"], item["id"]), reverse=True)
    return {
        "profiles": candidates,
        "locations": [r["location"] for r in location_rows],
        "likes_received_count": likes_received_cnt,
    }


@router.get("/suggestions")
def suggested_matches(current_user: dict = Depends(require_current_user)) -> dict:
    """Return compatibility-ranked match suggestions based on the 26-question quiz."""
    if not current_user.get("questionnaire_completed"):
        return {"suggestions": [], "questionnaire_completed": False}

    uid = current_user["id"]
    with db_session() as conn:
        rows = conn.execute(
            """
            SELECT u.*,
                   my_s.direction AS my_direction,
                   in_s.direction AS liked_you_direction
            FROM users u
            LEFT JOIN swipes my_s ON my_s.swiper_id = ? AND my_s.target_id = u.id
            LEFT JOIN swipes in_s ON in_s.swiper_id = u.id
                AND in_s.target_id = ?
                AND in_s.direction IN ('like', 'superlike')
            WHERE u.id != ?
              AND u.is_admin = 0
              AND u.is_suspended = 0
              AND u.profile_completed = 1
              AND u.questionnaire_completed = 1
              AND NOT EXISTS (
                  SELECT 1 FROM matches m
                  WHERE (m.user1_id = ? AND m.user2_id = u.id)
                     OR (m.user1_id = u.id AND m.user2_id = ?)
              )
              AND NOT EXISTS (
                  SELECT 1 FROM blocks b
                  WHERE (b.blocker_id = ? AND b.blocked_id = u.id)
                     OR (b.blocker_id = u.id AND b.blocked_id = ?)
              )
            """,
            (uid, uid, uid, uid, uid, uid, uid),
        ).fetchall()

    suggestions = []
    for row in rows:
        if row["my_direction"] == "pass":
            continue
        profile = serialize_user(row)
        if not _matches_preference(current_user, profile):
            continue

        _, shared = _score_candidate(current_user, profile)
        compat = compute_compatibility(
            current_user.get("questionnaire_answers", {}),
            profile.get("questionnaire_answers", {}),
        )
        if compat["answer_match_percentage"] < 30:
            continue

        suggestions.append(
            {
                "profile": profile,
                "match_percentage": compat["match_percentage"],
                "answer_match_percentage": compat["answer_match_percentage"],
                "exact_matches_count": compat["exact_matches_count"],
                "matched_highlights": compat["matched_highlights"],
                "section_scores": compat["section_scores"],
                "shared_interests": shared,
                "already_swiped": row["my_direction"],
                "liked_you": row["liked_you_direction"] in {"like", "superlike"},
                "liked_you_direction": row["liked_you_direction"],
            }
        )

    suggestions.sort(
        key=lambda item: (item["match_percentage"], item["exact_matches_count"], len(item["shared_interests"])),
        reverse=True,
    )
    return {"suggestions": suggestions, "questionnaire_completed": True}


@router.post("/swipe")
async def record_swipe(payload: SwipeRequest, current_user: dict = Depends(require_current_user)) -> dict:
    """Record a swipe, create a match on mutual interest, and notify the recipient."""
    if not current_user.get("profile_completed"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please complete your profile before swiping.",
        )
    if not current_user.get("questionnaire_completed"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please answer the 26 compatibility questions before swiping.",
        )

    if payload.target_id == current_user["id"]:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Cannot swipe on yourself.")

    notif_payload = None
    with db_session() as conn:
        target_row = conn.execute(
            "SELECT * FROM users WHERE id = ? AND is_admin = 0 AND is_suspended = 0 AND profile_completed = 1",
            (payload.target_id,),
        ).fetchone()
        if not target_row:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Target profile not found.")

        conn.execute(
            """
            INSERT INTO swipes (swiper_id, target_id, direction)
            VALUES (?, ?, ?)
            ON CONFLICT(swiper_id, target_id) DO UPDATE SET direction = excluded.direction, created_at = datetime('now')
            """,
            (current_user["id"], payload.target_id, payload.direction),
        )
        log_event(conn, current_user["id"], f"swipe_{payload.direction}", {"target_id": payload.target_id})

        matched = False
        match_payload = None

        if payload.direction in {"like", "superlike"}:
            reciprocal = conn.execute(
                """
                SELECT id FROM swipes
                WHERE swiper_id = ? AND target_id = ? AND direction IN ('like', 'superlike')
                """,
                (payload.target_id, current_user["id"]),
            ).fetchone()

            if reciprocal:
                u1, u2 = sorted((current_user["id"], payload.target_id))
                conn.execute(
                    "INSERT OR IGNORE INTO matches (user1_id, user2_id) VALUES (?, ?)",
                    (u1, u2),
                )
                match_row = conn.execute(
                    "SELECT * FROM matches WHERE user1_id = ? AND user2_id = ?",
                    (u1, u2),
                ).fetchone()
                matched = True
                match_payload = {
                    "id": match_row["id"],
                    "created_at": match_row["created_at"],
                    "partner": serialize_user(target_row),
                }
                log_event(conn, current_user["id"], "match_created", {"match_id": match_row["id"], "partner_id": payload.target_id})
                notif_kind = "match"
            else:
                notif_kind = payload.direction

            # Avoid duplicate unread like/star notifications from the same sender
            conn.execute(
                "DELETE FROM notifications WHERE user_id = ? AND actor_id = ? AND kind IN ('like', 'superlike') AND is_read = 0",
                (payload.target_id, current_user["id"]),
            )
            notif_cur = conn.execute(
                "INSERT INTO notifications (user_id, actor_id, kind) VALUES (?, ?, ?)",
                (payload.target_id, current_user["id"], notif_kind),
            )
            notif_row = conn.execute(
                "SELECT id, kind, is_read, created_at FROM notifications WHERE id = ?",
                (notif_cur.lastrowid,),
            ).fetchone()
            notif_payload = {
                "type": "notification",
                "notification": {
                    "id": notif_row["id"],
                    "kind": notif_row["kind"],
                    "is_read": bool(notif_row["is_read"]),
                    "created_at": notif_row["created_at"],
                    "actor": current_user,
                },
            }

    if notif_payload:
        await notification_manager.push_to_user(payload.target_id, notif_payload)

    return {"matched": matched, "match": match_payload}


@router.post("/discover/reset")
def reset_passes(current_user: dict = Depends(require_current_user)) -> dict:
    """Clear only 'pass' swipes so a user can re-browse profiles."""
    with db_session() as conn:
        conn.execute(
            "DELETE FROM swipes WHERE swiper_id = ? AND direction = 'pass'",
            (current_user["id"],),
        )
    return {"ok": True}


@router.get("/matches")
def list_matches(current_user: dict = Depends(require_current_user)) -> dict:
    """List all matches for the current user along with last message previews."""
    uid = current_user["id"]
    with db_session() as conn:
        rows = conn.execute(
            """
            SELECT m.id AS match_id, m.created_at AS matched_at,
                   u.*
            FROM matches m
            JOIN users u ON u.id = CASE WHEN m.user1_id = ? THEN m.user2_id ELSE m.user1_id END
            WHERE (m.user1_id = ? OR m.user2_id = ?)
              AND u.is_suspended = 0
              AND NOT EXISTS (
                  SELECT 1 FROM blocks b
                  WHERE (b.blocker_id = ? AND b.blocked_id = u.id)
                     OR (b.blocker_id = u.id AND b.blocked_id = ?)
              )
            ORDER BY m.id DESC
            """,
            (uid, uid, uid, uid, uid),
        ).fetchall()

        results = []
        for row in rows:
            last_msg = conn.execute(
                """
                SELECT id, sender_id, body, created_at
                FROM messages
                WHERE match_id = ?
                ORDER BY id DESC LIMIT 1
                """,
                (row["match_id"],),
            ).fetchone()
            results.append(
                {
                    "id": row["match_id"],
                    "created_at": row["matched_at"],
                    "partner": serialize_user(row),
                    "last_message": dict(last_msg) if last_msg else None,
                }
            )

    return {"matches": results}


@router.delete("/matches/{match_id}")
def unmatch(match_id: int, current_user: dict = Depends(require_current_user)) -> dict:
    """Remove a match and mark the partner as passed."""
    uid = current_user["id"]
    with db_session() as conn:
        match_row = conn.execute(
            "SELECT * FROM matches WHERE id = ? AND (user1_id = ? OR user2_id = ?)",
            (match_id, uid, uid),
        ).fetchone()
        if not match_row:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Match not found.")

        partner_id = match_row["user2_id"] if match_row["user1_id"] == uid else match_row["user1_id"]
        conn.execute("DELETE FROM matches WHERE id = ?", (match_id,))
        conn.execute(
            """
            INSERT INTO swipes (swiper_id, target_id, direction)
            VALUES (?, ?, 'pass')
            ON CONFLICT(swiper_id, target_id) DO UPDATE SET direction = 'pass'
            """,
            (uid, partner_id),
        )
        log_event(conn, uid, "match_removed", {"match_id": match_id})
    return {"ok": True}


@router.post("/blocks/{user_id}")
def block_user(user_id: int, current_user: dict = Depends(require_current_user)) -> dict:
    """Block another user permanently and remove any shared match."""
    uid = current_user["id"]
    if user_id == uid:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Cannot block yourself.")

    u1, u2 = sorted((uid, user_id))
    with db_session() as conn:
        conn.execute("INSERT OR IGNORE INTO blocks (blocker_id, blocked_id) VALUES (?, ?)", (uid, user_id))
        conn.execute("DELETE FROM matches WHERE user1_id = ? AND user2_id = ?", (u1, u2))
        log_event(conn, uid, "user_blocked", {"blocked_user_id": user_id})
    return {"ok": True}
