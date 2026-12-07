"""SQLite database connection, schema initialization, and lightweight migrations."""

from __future__ import annotations

import json
import os
import sqlite3
from contextlib import contextmanager
from pathlib import Path
from typing import Iterator

BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = Path(os.getenv("DATA_DIR", str(BASE_DIR))).resolve()
DB_PATH = Path(os.getenv("DB_PATH", str(DATA_DIR / "dating_app.db"))).resolve()
UPLOADS_DIR = Path(os.getenv("UPLOADS_DIR", str(DATA_DIR / "uploads"))).resolve()


def ensure_dirs() -> None:
    """Ensure local storage and database directories exist."""
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    UPLOADS_DIR.mkdir(parents=True, exist_ok=True)


def get_connection() -> sqlite3.Connection:
    """Create a configured SQLite connection with row factory and foreign keys."""
    conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


@contextmanager
def db_session() -> Iterator[sqlite3.Connection]:
    """Yield a database connection that commits on success and rolls back on error."""
    conn = get_connection()
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def _migrate_users_columns(conn: sqlite3.Connection) -> None:
    """Ensure universal profile columns exist on databases created by earlier versions."""
    existing = {row["name"] for row in conn.execute("PRAGMA table_info(users)").fetchall()}
    migrations = {
        "password_hash": "ALTER TABLE users ADD COLUMN password_hash TEXT NOT NULL DEFAULT ''",
        "login_password": "ALTER TABLE users ADD COLUMN login_password TEXT NOT NULL DEFAULT ''",
        "location": "ALTER TABLE users ADD COLUMN location TEXT NOT NULL DEFAULT ''",
        "occupation": "ALTER TABLE users ADD COLUMN occupation TEXT NOT NULL DEFAULT ''",
        "neighborhood": "ALTER TABLE users ADD COLUMN neighborhood TEXT NOT NULL DEFAULT ''",
        "questionnaire_answers": "ALTER TABLE users ADD COLUMN questionnaire_answers TEXT NOT NULL DEFAULT '{}'",
        "questionnaire_completed": "ALTER TABLE users ADD COLUMN questionnaire_completed INTEGER NOT NULL DEFAULT 0",
    }
    for col, ddl in migrations.items():
        if col not in existing:
            conn.execute(ddl)

    if "campus" in existing:
        conn.execute("UPDATE users SET location = campus WHERE location = '' AND campus != ''")
    if "major" in existing:
        conn.execute("UPDATE users SET occupation = major WHERE occupation = '' AND major != ''")
    if "campus_zone" in existing:
        conn.execute("UPDATE users SET neighborhood = campus_zone WHERE neighborhood = '' AND campus_zone != ''")


def _migrate_notifications_table(conn: sqlite3.Connection) -> None:
    """Upgrade notifications CHECK constraint on older DBs to allow chat_request and chat_accepted."""
    row = conn.execute(
        "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'notifications'"
    ).fetchone()
    if not row or not row["sql"]:
        return
    if "chat_request" in row["sql"]:
        return

    conn.executescript(
        """
        PRAGMA foreign_keys = OFF;
        CREATE TABLE notifications_new (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            actor_id INTEGER NOT NULL,
            kind TEXT NOT NULL CHECK (kind IN ('like', 'superlike', 'match', 'chat_request', 'chat_accepted')),
            is_read INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
            FOREIGN KEY (actor_id) REFERENCES users(id) ON DELETE CASCADE
        );
        INSERT INTO notifications_new (id, user_id, actor_id, kind, is_read, created_at)
        SELECT id, user_id, actor_id, kind, is_read, created_at FROM notifications;
        DROP TABLE notifications;
        ALTER TABLE notifications_new RENAME TO notifications;
        PRAGMA foreign_keys = ON;
        """
    )


def init_db() -> None:
    """Create tables if they do not exist and apply lightweight migrations."""
    ensure_dirs()
    with db_session() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                email TEXT NOT NULL UNIQUE,
                password_hash TEXT NOT NULL DEFAULT '',
                login_password TEXT NOT NULL DEFAULT '',
                name TEXT NOT NULL DEFAULT '',
                age INTEGER NOT NULL DEFAULT 22,
                pronouns TEXT NOT NULL DEFAULT '',
                gender TEXT NOT NULL DEFAULT 'prefer_not_to_say',
                looking_for TEXT NOT NULL DEFAULT 'everyone',
                location TEXT NOT NULL DEFAULT '',
                occupation TEXT NOT NULL DEFAULT '',
                neighborhood TEXT NOT NULL DEFAULT '',
                bio TEXT NOT NULL DEFAULT '',
                interests TEXT NOT NULL DEFAULT '[]',
                photo_url TEXT NOT NULL DEFAULT '',
                profile_completed INTEGER NOT NULL DEFAULT 0,
                questionnaire_answers TEXT NOT NULL DEFAULT '{}',
                questionnaire_completed INTEGER NOT NULL DEFAULT 0,
                is_verified INTEGER NOT NULL DEFAULT 1,
                is_admin INTEGER NOT NULL DEFAULT 0,
                is_suspended INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL DEFAULT (datetime('now'))
            );

            CREATE TABLE IF NOT EXISTS otp_codes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                email TEXT NOT NULL,
                code TEXT NOT NULL,
                attempts INTEGER NOT NULL DEFAULT 0,
                expires_at TEXT NOT NULL,
                used INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL DEFAULT (datetime('now'))
            );

            CREATE TABLE IF NOT EXISTS sessions (
                token TEXT PRIMARY KEY,
                user_id INTEGER NOT NULL,
                created_at TEXT NOT NULL DEFAULT (datetime('now')),
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS swipes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                swiper_id INTEGER NOT NULL,
                target_id INTEGER NOT NULL,
                direction TEXT NOT NULL CHECK (direction IN ('like', 'pass', 'superlike')),
                created_at TEXT NOT NULL DEFAULT (datetime('now')),
                UNIQUE (swiper_id, target_id),
                FOREIGN KEY (swiper_id) REFERENCES users(id) ON DELETE CASCADE,
                FOREIGN KEY (target_id) REFERENCES users(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS matches (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user1_id INTEGER NOT NULL,
                user2_id INTEGER NOT NULL,
                created_at TEXT NOT NULL DEFAULT (datetime('now')),
                UNIQUE (user1_id, user2_id),
                FOREIGN KEY (user1_id) REFERENCES users(id) ON DELETE CASCADE,
                FOREIGN KEY (user2_id) REFERENCES users(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS messages (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                match_id INTEGER NOT NULL,
                sender_id INTEGER NOT NULL,
                body TEXT NOT NULL,
                created_at TEXT NOT NULL DEFAULT (datetime('now')),
                FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE CASCADE,
                FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS blocks (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                blocker_id INTEGER NOT NULL,
                blocked_id INTEGER NOT NULL,
                created_at TEXT NOT NULL DEFAULT (datetime('now')),
                UNIQUE (blocker_id, blocked_id),
                FOREIGN KEY (blocker_id) REFERENCES users(id) ON DELETE CASCADE,
                FOREIGN KEY (blocked_id) REFERENCES users(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS reports (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                reporter_id INTEGER NOT NULL,
                reported_user_id INTEGER NOT NULL,
                match_id INTEGER,
                reason TEXT NOT NULL,
                details TEXT NOT NULL DEFAULT '',
                status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'dismissed', 'suspended')),
                resolution_note TEXT NOT NULL DEFAULT '',
                created_at TEXT NOT NULL DEFAULT (datetime('now')),
                resolved_at TEXT,
                FOREIGN KEY (reporter_id) REFERENCES users(id) ON DELETE CASCADE,
                FOREIGN KEY (reported_user_id) REFERENCES users(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS events (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER,
                event_type TEXT NOT NULL,
                metadata TEXT NOT NULL DEFAULT '{}',
                created_at TEXT NOT NULL DEFAULT (datetime('now'))
            );

            CREATE TABLE IF NOT EXISTS owner_auth (
                id INTEGER PRIMARY KEY CHECK (id = 1),
                password_hash TEXT NOT NULL,
                updated_at TEXT NOT NULL DEFAULT (datetime('now'))
            );

            CREATE TABLE IF NOT EXISTS owner_sessions (
                token TEXT PRIMARY KEY,
                created_at TEXT NOT NULL DEFAULT (datetime('now'))
            );

            CREATE TABLE IF NOT EXISTS site_settings (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS notifications (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                actor_id INTEGER NOT NULL,
                kind TEXT NOT NULL CHECK (kind IN ('like', 'superlike', 'match', 'chat_request', 'chat_accepted')),
                is_read INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL DEFAULT (datetime('now')),
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
                FOREIGN KEY (actor_id) REFERENCES users(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS chat_requests (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                sender_id INTEGER NOT NULL,
                receiver_id INTEGER NOT NULL,
                intro_message TEXT NOT NULL DEFAULT '',
                status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined')),
                match_id INTEGER,
                created_at TEXT NOT NULL DEFAULT (datetime('now')),
                responded_at TEXT,
                UNIQUE (sender_id, receiver_id),
                FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE,
                FOREIGN KEY (receiver_id) REFERENCES users(id) ON DELETE CASCADE,
                FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE SET NULL
            );
            """
        )
        _migrate_users_columns(conn)
        _migrate_notifications_table(conn)


def serialize_user(row: sqlite3.Row, include_private: bool = False) -> dict:
    """Convert a SQLite user row into a JSON-friendly profile dictionary."""
    interests_raw = row["interests"] or "[]"
    try:
        interests = json.loads(interests_raw)
    except json.JSONDecodeError:
        interests = []

    keys = row.keys()
    location = row["location"] if "location" in keys else ""
    occupation = row["occupation"] if "occupation" in keys else ""
    neighborhood = row["neighborhood"] if "neighborhood" in keys else ""
    questionnaire_completed = bool(row["questionnaire_completed"]) if "questionnaire_completed" in keys else False

    result = {
        "id": row["id"],
        "email": row["email"],
        "name": row["name"],
        "age": row["age"],
        "pronouns": row["pronouns"],
        "gender": row["gender"],
        "looking_for": row["looking_for"],
        "location": location,
        "occupation": occupation,
        "neighborhood": neighborhood,
        "bio": row["bio"],
        "interests": interests,
        "photo_url": row["photo_url"],
        "profile_completed": bool(row["profile_completed"]),
        "questionnaire_completed": questionnaire_completed,
        "is_verified": bool(row["is_verified"]),
        "is_admin": bool(row["is_admin"]),
        "is_suspended": bool(row["is_suspended"]),
        "created_at": row["created_at"],
    }

    if include_private:
        answers_raw = row["questionnaire_answers"] if "questionnaire_answers" in keys else "{}"
        try:
            questionnaire_answers = json.loads(answers_raw or "{}")
        except json.JSONDecodeError:
            questionnaire_answers = {}
        result["questionnaire_answers"] = questionnaire_answers

    return result


def log_event(conn: sqlite3.Connection, user_id: int | None, event_type: str, metadata: dict | None = None) -> None:
    """Record an analytics event in the local event log."""
    conn.execute(
        "INSERT INTO events (user_id, event_type, metadata) VALUES (?, ?, ?)",
        (user_id, event_type, json.dumps(metadata or {})),
    )
