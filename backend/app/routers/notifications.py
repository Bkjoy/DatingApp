"""Notifications, Likes/Stars received, and real-time WebSocket notification stream."""

from __future__ import annotations

from collections import defaultdict
from fastapi import APIRouter, Depends, Query, WebSocket, WebSocketDisconnect

from ..auth_utils import get_user_by_token, require_current_user
from ..database import db_session, serialize_user

router = APIRouter(tags=["notifications"])


class NotificationManager:
    """Manage active WebSocket connections per user_id for instant like/star/match alerts."""

    def __init__(self) -> None:
        self.connections: dict[int, set[WebSocket]] = defaultdict(set)

    async def connect(self, user_id: int, websocket: WebSocket) -> None:
        await websocket.accept()
        self.connections[user_id].add(websocket)

    def disconnect(self, user_id: int, websocket: WebSocket) -> None:
        self.connections[user_id].discard(websocket)
        if not self.connections[user_id]:
            self.connections.pop(user_id, None)

    async def push_to_user(self, user_id: int, payload: dict) -> None:
        stale: list[WebSocket] = []
        for ws in list(self.connections.get(user_id, set())):
            try:
                await ws.send_json(payload)
            except Exception:
                stale.append(ws)
        for ws in stale:
            self.disconnect(user_id, ws)


notification_manager = NotificationManager()


@router.get("/api/notifications")
def get_notifications(current_user: dict = Depends(require_current_user)) -> dict:
    """Return recent like, star, and match notifications with sender details."""
    uid = current_user["id"]
    with db_session() as conn:
        rows = conn.execute(
            """
            SELECT n.id, n.kind, n.is_read, n.created_at,
                   u.*
            FROM notifications n
            JOIN users u ON u.id = n.actor_id
            WHERE n.user_id = ?
              AND u.is_suspended = 0
              AND u.is_admin = 0
              AND NOT EXISTS (
                  SELECT 1 FROM blocks b
                  WHERE (b.blocker_id = ? AND b.blocked_id = u.id)
                     OR (b.blocker_id = u.id AND b.blocked_id = ?)
              )
            ORDER BY n.id DESC
            LIMIT 50
            """,
            (uid, uid, uid),
        ).fetchall()

    items = []
    unread_count = 0
    for r in rows:
        is_read = bool(r["is_read"])
        if not is_read:
            unread_count += 1
        items.append(
            {
                "id": r["id"],
                "kind": r["kind"],
                "is_read": is_read,
                "created_at": r["created_at"],
                "actor": serialize_user(r),
            }
        )

    return {"notifications": items, "unread_count": unread_count}


@router.post("/api/notifications/read")
def mark_notifications_read(
    notification_id: int | None = Query(default=None),
    current_user: dict = Depends(require_current_user),
) -> dict:
    """Mark one or all notifications as read for the current user."""
    with db_session() as conn:
        if notification_id is not None:
            conn.execute(
                "UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?",
                (notification_id, current_user["id"]),
            )
        else:
            conn.execute(
                "UPDATE notifications SET is_read = 1 WHERE user_id = ? AND is_read = 0",
                (current_user["id"],),
            )
    return {"ok": True}


@router.get("/api/likes/received")
def get_likes_received(current_user: dict = Depends(require_current_user)) -> dict:
    """List everyone who liked or starred (superliked) the current user."""
    uid = current_user["id"]
    with db_session() as conn:
        rows = conn.execute(
            """
            SELECT s.direction AS like_direction, s.created_at AS liked_at,
                   my_s.direction AS my_direction,
                   m.id AS match_id,
                   u.*
            FROM swipes s
            JOIN users u ON u.id = s.swiper_id
            LEFT JOIN swipes my_s ON my_s.swiper_id = ? AND my_s.target_id = u.id
            LEFT JOIN matches m ON (
                (m.user1_id = ? AND m.user2_id = u.id)
                OR (m.user1_id = u.id AND m.user2_id = ?)
            )
            WHERE s.target_id = ?
              AND s.direction IN ('like', 'superlike')
              AND u.is_suspended = 0
              AND u.is_admin = 0
              AND NOT EXISTS (
                  SELECT 1 FROM blocks b
                  WHERE (b.blocker_id = ? AND b.blocked_id = u.id)
                     OR (b.blocker_id = u.id AND b.blocked_id = ?)
              )
            ORDER BY
              CASE WHEN m.id IS NULL AND (my_s.direction IS NULL) THEN 0 ELSE 1 END,
              CASE WHEN s.direction = 'superlike' THEN 0 ELSE 1 END,
              s.id DESC
            """,
            (uid, uid, uid, uid, uid, uid),
        ).fetchall()

    likes = []
    for r in rows:
        if r["match_id"] is not None:
            status = "matched"
        elif r["my_direction"] == "pass":
            status = "passed"
        else:
            status = "pending"

        likes.append(
            {
                "direction": r["like_direction"],
                "liked_at": r["liked_at"],
                "status": status,
                "match_id": r["match_id"],
                "sender": serialize_user(r),
            }
        )

    return {"likes": likes}


@router.websocket("/ws/notifications")
async def websocket_notifications(websocket: WebSocket, token: str = Query(...)) -> None:
    """Authenticate WebSocket connection and stream live like, star, and match notifications."""
    with db_session() as conn:
        user = get_user_by_token(conn, token)

    if not user or user["is_suspended"]:
        await websocket.close(code=4403)
        return

    user_id = user["id"]
    await notification_manager.connect(user_id, websocket)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        notification_manager.disconnect(user_id, websocket)
    except Exception:
        notification_manager.disconnect(user_id, websocket)
