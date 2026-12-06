"""Chat request endpoints allowing any member to request a chat and start chatting upon acceptance."""

from __future__ import annotations

from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Query, status

from ..auth_utils import require_current_user
from ..database import db_session, log_event, serialize_user
from ..models import ChatRequestCreate, ChatRequestRespond
from .notifications import notification_manager

router = APIRouter(prefix="/api/chat-requests", tags=["chat-requests"])


def _ensure_match(conn, user_a: int, user_b: int) -> int:
    u1, u2 = sorted((user_a, user_b))
    conn.execute("INSERT OR IGNORE INTO matches (user1_id, user2_id) VALUES (?, ?)", (u1, u2))
    row = conn.execute("SELECT id FROM matches WHERE user1_id = ? AND user2_id = ?", (u1, u2)).fetchone()
    return int(row["id"])


def _create_notification(conn, recipient_id: int, actor_id: int, kind: str, actor_profile: dict) -> dict:
    conn.execute(
        "DELETE FROM notifications WHERE user_id = ? AND actor_id = ? AND kind = ? AND is_read = 0",
        (recipient_id, actor_id, kind),
    )
    cur = conn.execute(
        "INSERT INTO notifications (user_id, actor_id, kind) VALUES (?, ?, ?)",
        (recipient_id, actor_id, kind),
    )
    row = conn.execute(
        "SELECT id, kind, is_read, created_at FROM notifications WHERE id = ?",
        (cur.lastrowid,),
    ).fetchone()
    return {
        "type": "notification",
        "notification": {
            "id": row["id"],
            "kind": row["kind"],
            "is_read": bool(row["is_read"]),
            "created_at": row["created_at"],
            "actor": actor_profile,
        },
    }


@router.get("")
def list_chat_requests(
    search: str | None = Query(default=None),
    current_user: dict = Depends(require_current_user),
) -> dict:
    """Return incoming/outgoing chat requests and browsable members who can receive a chat request."""
    uid = current_user["id"]
    with db_session() as conn:
        incoming_rows = conn.execute(
            """
            SELECT cr.id AS req_id, cr.intro_message, cr.status AS req_status, cr.match_id AS req_match_id,
                   cr.created_at AS req_created_at, cr.responded_at,
                   u.*
            FROM chat_requests cr
            JOIN users u ON u.id = cr.sender_id
            WHERE cr.receiver_id = ?
              AND u.is_suspended = 0
              AND u.is_admin = 0
              AND NOT EXISTS (
                  SELECT 1 FROM blocks b
                  WHERE (b.blocker_id = ? AND b.blocked_id = u.id)
                     OR (b.blocker_id = u.id AND b.blocked_id = ?)
              )
            ORDER BY CASE WHEN cr.status = 'pending' THEN 0 ELSE 1 END, cr.id DESC
            """,
            (uid, uid, uid),
        ).fetchall()

        outgoing_rows = conn.execute(
            """
            SELECT cr.id AS req_id, cr.intro_message, cr.status AS req_status, cr.match_id AS req_match_id,
                   cr.created_at AS req_created_at, cr.responded_at,
                   u.*
            FROM chat_requests cr
            JOIN users u ON u.id = cr.receiver_id
            WHERE cr.sender_id = ?
              AND u.is_suspended = 0
              AND u.is_admin = 0
              AND NOT EXISTS (
                  SELECT 1 FROM blocks b
                  WHERE (b.blocker_id = ? AND b.blocked_id = u.id)
                     OR (b.blocker_id = u.id AND b.blocked_id = ?)
              )
            ORDER BY cr.id DESC
            """,
            (uid, uid, uid),
        ).fetchall()

        member_rows = conn.execute(
            """
            SELECT u.*,
                   in_s.direction AS received_direction,
                   m.id AS existing_match_id,
                   out_r.id AS out_req_id, out_r.status AS out_req_status,
                   in_r.id AS in_req_id, in_r.status AS in_req_status
            FROM users u
            JOIN swipes in_s ON in_s.swiper_id = u.id
                AND in_s.target_id = ?
                AND in_s.direction IN ('like', 'superlike')
            LEFT JOIN matches m ON (
                (m.user1_id = ? AND m.user2_id = u.id)
                OR (m.user1_id = u.id AND m.user2_id = ?)
            )
            LEFT JOIN chat_requests out_r ON out_r.sender_id = ? AND out_r.receiver_id = u.id
            LEFT JOIN chat_requests in_r ON in_r.sender_id = u.id AND in_r.receiver_id = ?
            WHERE u.id != ?
              AND u.is_admin = 0
              AND u.is_suspended = 0
              AND u.profile_completed = 1
              AND NOT EXISTS (
                  SELECT 1 FROM blocks b
                  WHERE (b.blocker_id = ? AND b.blocked_id = u.id)
                     OR (b.blocker_id = u.id AND b.blocked_id = ?)
              )
            ORDER BY CASE WHEN in_s.direction = 'superlike' THEN 0 ELSE 1 END, in_s.id DESC
            """,
            (uid, uid, uid, uid, uid, uid, uid, uid),
        ).fetchall()

    incoming = [
        {
            "id": r["req_id"],
            "intro_message": r["intro_message"],
            "status": r["req_status"],
            "match_id": r["req_match_id"],
            "created_at": r["req_created_at"],
            "responded_at": r["responded_at"],
            "sender": serialize_user(r),
        }
        for r in incoming_rows
    ]

    outgoing = [
        {
            "id": r["req_id"],
            "intro_message": r["intro_message"],
            "status": r["req_status"],
            "match_id": r["req_match_id"],
            "created_at": r["req_created_at"],
            "responded_at": r["responded_at"],
            "receiver": serialize_user(r),
        }
        for r in outgoing_rows
    ]

    search_filter = search.strip().lower() if search else ""
    directory = []
    for r in member_rows:
        profile = serialize_user(r)
        if search_filter:
            hay = " ".join(
                [
                    profile["name"],
                    profile["location"],
                    profile["occupation"],
                    profile["neighborhood"],
                    profile["bio"],
                    " ".join(profile["interests"]),
                ]
            ).lower()
            if search_filter not in hay:
                continue

        if r["existing_match_id"] is not None:
            rel = "matched"
        elif r["in_req_status"] == "pending":
            rel = "incoming_pending"
        elif r["out_req_status"] == "pending":
            rel = "outgoing_pending"
        else:
            rel = "none"

        directory.append(
            {
                "member": profile,
                "received_direction": r["received_direction"],
                "relationship": rel,
                "match_id": r["existing_match_id"],
                "outgoing_request_id": r["out_req_id"],
                "incoming_request_id": r["in_req_id"],
            }
        )

    pending_incoming_count = sum(1 for item in incoming if item["status"] == "pending")
    return {
        "incoming": incoming,
        "outgoing": outgoing,
        "directory": directory,
        "pending_incoming_count": pending_incoming_count,
    }


@router.post("")
async def send_chat_request(
    payload: ChatRequestCreate,
    current_user: dict = Depends(require_current_user),
) -> dict:
    """Send a chat request to any active member (or auto-accept if they already requested you)."""
    if not current_user.get("profile_completed"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please complete your profile before sending a chat request.",
        )

    uid = current_user["id"]
    if payload.receiver_id == uid:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Cannot send a chat request to yourself.")

    intro = payload.intro_message.strip()
    notif_target_id = None
    notif_payload = None

    with db_session() as conn:
        target = conn.execute(
            "SELECT * FROM users WHERE id = ? AND is_admin = 0 AND is_suspended = 0",
            (payload.receiver_id,),
        ).fetchone()
        if not target:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Member not found.")

        blocked = conn.execute(
            """
            SELECT 1 FROM blocks
            WHERE (blocker_id = ? AND blocked_id = ?) OR (blocker_id = ? AND blocked_id = ?)
            """,
            (uid, payload.receiver_id, payload.receiver_id, uid),
        ).fetchone()
        if blocked:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Cannot request chat with this user.")

        u1, u2 = sorted((uid, payload.receiver_id))
        existing_match = conn.execute(
            "SELECT id FROM matches WHERE user1_id = ? AND user2_id = ?",
            (u1, u2),
        ).fetchone()
        if existing_match:
            return {"status": "accepted", "already_matched": True, "match_id": existing_match["id"]}

        # Only allow chat requests if the recipient gave this user a Like or Star
        received_swipe = conn.execute(
            """
            SELECT id FROM swipes
            WHERE swiper_id = ? AND target_id = ? AND direction IN ('like', 'superlike')
            """,
            (payload.receiver_id, uid),
        ).fetchone()
        if not received_swipe:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You can only request a chat with someone who gave you a like or star.",
            )

        # Check if the other person already sent us a pending chat request -> auto-accept!
        reverse_req = conn.execute(
            "SELECT * FROM chat_requests WHERE sender_id = ? AND receiver_id = ? AND status = 'pending'",
            (payload.receiver_id, uid),
        ).fetchone()
        if reverse_req:
            match_id = _ensure_match(conn, uid, payload.receiver_id)
            now = datetime.now(timezone.utc).isoformat()
            conn.execute(
                "UPDATE chat_requests SET status = 'accepted', match_id = ?, responded_at = ? WHERE id = ?",
                (match_id, now, reverse_req["id"]),
            )
            if reverse_req["intro_message"]:
                conn.execute(
                    "INSERT INTO messages (match_id, sender_id, body) VALUES (?, ?, ?)",
                    (match_id, payload.receiver_id, reverse_req["intro_message"]),
                )
            if intro:
                conn.execute(
                    "INSERT INTO messages (match_id, sender_id, body) VALUES (?, ?, ?)",
                    (match_id, uid, intro),
                )
            notif_target_id = payload.receiver_id
            notif_payload = _create_notification(conn, payload.receiver_id, uid, "chat_accepted", current_user)
            log_event(conn, uid, "chat_request_auto_accepted", {"match_id": match_id, "partner_id": payload.receiver_id})
            result = {"status": "accepted", "already_matched": False, "match_id": match_id}
        else:
            conn.execute(
                """
                INSERT INTO chat_requests (sender_id, receiver_id, intro_message, status, match_id, responded_at)
                VALUES (?, ?, ?, 'pending', NULL, NULL)
                ON CONFLICT(sender_id, receiver_id) DO UPDATE SET
                    intro_message = excluded.intro_message,
                    status = 'pending',
                    match_id = NULL,
                    created_at = datetime('now'),
                    responded_at = NULL
                """,
                (uid, payload.receiver_id, intro),
            )
            req_row = conn.execute(
                "SELECT id FROM chat_requests WHERE sender_id = ? AND receiver_id = ?",
                (uid, payload.receiver_id),
            ).fetchone()
            notif_target_id = payload.receiver_id
            notif_payload = _create_notification(conn, payload.receiver_id, uid, "chat_request", current_user)
            log_event(conn, uid, "chat_request_sent", {"request_id": req_row["id"], "receiver_id": payload.receiver_id})
            result = {"id": req_row["id"], "status": "pending", "match_id": None}

    if notif_target_id and notif_payload:
        await notification_manager.push_to_user(notif_target_id, notif_payload)

    return result


@router.post("/{request_id}/respond")
async def respond_to_chat_request(
    request_id: int,
    payload: ChatRequestRespond,
    current_user: dict = Depends(require_current_user),
) -> dict:
    """Accept or decline an incoming chat request. Accepting unlocks a live chat."""
    uid = current_user["id"]
    now = datetime.now(timezone.utc).isoformat()
    notif_target_id = None
    notif_payload = None

    with db_session() as conn:
        req_row = conn.execute(
            "SELECT * FROM chat_requests WHERE id = ? AND receiver_id = ?",
            (request_id, uid),
        ).fetchone()
        if not req_row:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Chat request not found.")
        if req_row["status"] != "pending":
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="This chat request has already been handled.")

        if payload.action == "decline":
            conn.execute(
                "UPDATE chat_requests SET status = 'declined', responded_at = ? WHERE id = ?",
                (now, request_id),
            )
            log_event(conn, uid, "chat_request_declined", {"request_id": request_id})
            return {"status": "declined", "match_id": None}

        match_id = _ensure_match(conn, req_row["sender_id"], uid)
        conn.execute(
            "UPDATE chat_requests SET status = 'accepted', match_id = ?, responded_at = ? WHERE id = ?",
            (match_id, now, request_id),
        )
        if req_row["intro_message"]:
            conn.execute(
                "INSERT INTO messages (match_id, sender_id, body) VALUES (?, ?, ?)",
                (match_id, req_row["sender_id"], req_row["intro_message"]),
            )

        notif_target_id = req_row["sender_id"]
        notif_payload = _create_notification(conn, req_row["sender_id"], uid, "chat_accepted", current_user)
        log_event(conn, uid, "chat_request_accepted", {"request_id": request_id, "match_id": match_id})
        result = {"status": "accepted", "match_id": match_id}

    if notif_target_id and notif_payload:
        await notification_manager.push_to_user(notif_target_id, notif_payload)

    return result


@router.delete("/{request_id}")
def cancel_chat_request(
    request_id: int,
    current_user: dict = Depends(require_current_user),
) -> dict:
    """Withdraw a pending outgoing chat request."""
    with db_session() as conn:
        cur = conn.execute(
            "DELETE FROM chat_requests WHERE id = ? AND sender_id = ? AND status = 'pending'",
            (request_id, current_user["id"]),
        )
        if cur.rowcount == 0:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Pending chat request not found.")
    return {"ok": True}
