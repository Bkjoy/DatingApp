"""Real-time WebSocket chat and message history endpoints."""

from __future__ import annotations

from collections import defaultdict
from fastapi import APIRouter, Depends, HTTPException, Query, WebSocket, WebSocketDisconnect, status

from ..auth_utils import get_user_by_token, require_current_user
from ..database import db_session, log_event
from ..models import MessageCreate
from ..questionnaire import get_match_compatibility

router = APIRouter(tags=["chat"])


class RoomManager:
    """Manage active WebSocket connections grouped by match_id."""

    def __init__(self) -> None:
        self.rooms: dict[int, set[WebSocket]] = defaultdict(set)

    async def connect(self, match_id: int, websocket: WebSocket) -> None:
        await websocket.accept()
        self.rooms[match_id].add(websocket)

    def disconnect(self, match_id: int, websocket: WebSocket) -> None:
        self.rooms[match_id].discard(websocket)
        if not self.rooms[match_id]:
            self.rooms.pop(match_id, None)

    async def broadcast(self, match_id: int, payload: dict) -> None:
        stale: list[WebSocket] = []
        for ws in list(self.rooms.get(match_id, set())):
            try:
                await ws.send_json(payload)
            except Exception:
                stale.append(ws)
        for ws in stale:
            self.disconnect(match_id, ws)


room_manager = RoomManager()


def _verify_match_member(match_id: int, user_id: int) -> None:
    with db_session() as conn:
        row = conn.execute(
            "SELECT id FROM matches WHERE id = ? AND (user1_id = ? OR user2_id = ?)",
            (match_id, user_id, user_id),
        ).fetchone()
    if not row:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You are not a member of this match.")


def _save_message(match_id: int, sender_id: int, body: str) -> dict:
    clean_body = body.strip()
    if not clean_body:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Message cannot be empty.")

    with db_session() as conn:
        cur = conn.execute(
            "INSERT INTO messages (match_id, sender_id, body) VALUES (?, ?, ?)",
            (match_id, sender_id, clean_body),
        )
        msg_row = conn.execute("SELECT * FROM messages WHERE id = ?", (cur.lastrowid,)).fetchone()
        log_event(conn, sender_id, "message_sent", {"match_id": match_id})
        return dict(msg_row)


@router.get("/api/matches/{match_id}/messages")
def get_messages(match_id: int, current_user: dict = Depends(require_current_user)) -> dict:
    """Return chronological chat history and gated compatibility info for a match."""
    _verify_match_member(match_id, current_user["id"])
    with db_session() as conn:
        rows = conn.execute(
            "SELECT id, match_id, sender_id, body, created_at FROM messages WHERE match_id = ? ORDER BY id ASC",
            (match_id,),
        ).fetchall()
        compat_info = get_match_compatibility(conn, match_id, current_user["id"])
    return {"messages": [dict(r) for r in rows], **compat_info}


@router.post("/api/matches/{match_id}/messages")
async def send_message_http(
    match_id: int,
    payload: MessageCreate,
    current_user: dict = Depends(require_current_user),
) -> dict:
    """Send a chat message via REST and broadcast to any active WebSocket listeners."""
    _verify_match_member(match_id, current_user["id"])
    msg = _save_message(match_id, current_user["id"], payload.body)
    with db_session() as conn:
        compat_info = get_match_compatibility(conn, match_id, current_user["id"])
    await room_manager.broadcast(
        match_id,
        {"type": "message", "message": msg, "both_messaged": compat_info["compatibility_unlocked"]},
    )
    return {"message": msg, **compat_info}


@router.websocket("/ws/chat/{match_id}")
async def websocket_chat(
    websocket: WebSocket,
    match_id: int,
    token: str = Query(...),
) -> None:
    """Authenticate WebSocket connection and stream real-time chat messages."""
    with db_session() as conn:
        user = get_user_by_token(conn, token)
        is_member = False
        if user and not user["is_suspended"]:
            row = conn.execute(
                "SELECT id FROM matches WHERE id = ? AND (user1_id = ? OR user2_id = ?)",
                (match_id, user["id"], user["id"]),
            ).fetchone()
            is_member = row is not None

    if not user or not is_member:
        await websocket.close(code=4403)
        return

    await room_manager.connect(match_id, websocket)
    try:
        while True:
            raw = await websocket.receive_text()
            if raw == "ping":
                continue
            try:
                import json
                data = json.loads(raw)
            except Exception:
                continue
            if not isinstance(data, dict):
                continue
            text = str(data.get("body", "")).strip()
            if not text:
                continue
            msg = _save_message(match_id, user["id"], text[:1000])
            with db_session() as conn:
                compat_info = get_match_compatibility(conn, match_id, user["id"])
            await room_manager.broadcast(
                match_id,
                {"type": "message", "message": msg, "both_messaged": compat_info["compatibility_unlocked"]},
            )
    except WebSocketDisconnect:
        room_manager.disconnect(match_id, websocket)
    except Exception:
        room_manager.disconnect(match_id, websocket)
