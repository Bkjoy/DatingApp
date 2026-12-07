"""FastAPI entrypoint for the College Dating Website."""

from __future__ import annotations

from contextlib import asynccontextmanager
from pathlib import Path
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from .config import load_settings
from .database import UPLOADS_DIR, ensure_dirs, init_db
from .routers import auth, chat, chat_requests, matching, moderation, notifications, owner, profiles


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Initialize SQLite schema and local media storage on startup."""
    ensure_dirs()
    init_db()
    yield


settings = load_settings()

app = FastAPI(
    title=f"{settings.app_name} API",
    description="Modern dating web application with profiles, matching, real-time WebSocket chat, and moderation.",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

ensure_dirs()
app.mount("/uploads", StaticFiles(directory=str(UPLOADS_DIR)), name="uploads")

app.include_router(auth.router)
app.include_router(owner.router)
app.include_router(profiles.router)
app.include_router(matching.router)
app.include_router(chat_requests.router)
app.include_router(notifications.router)
app.include_router(chat.router)
app.include_router(moderation.router)


@app.get("/api/health")
def health_check() -> dict:
    """Simple gateway health check."""
    return {"status": "ok", "service": f"{settings.app_name} API"}


# Production static serving when frontend/dist has been built
FRONTEND_DIST = Path(__file__).resolve().parent.parent.parent / "frontend" / "dist"
if (FRONTEND_DIST / "assets").exists():
    app.mount("/assets", StaticFiles(directory=str(FRONTEND_DIST / "assets")), name="frontend-assets")

    @app.get("/{full_path:path}")
    def serve_spa(full_path: str):
        if full_path.startswith(("api/", "uploads/", "ws/")) or full_path in {"api", "uploads", "ws"}:
            raise HTTPException(status_code=404, detail="Not found")

        if full_path:
            candidate = (FRONTEND_DIST / full_path).resolve()
            if candidate.is_relative_to(FRONTEND_DIST.resolve()) and candidate.is_file():
                return FileResponse(candidate)

        index_file = FRONTEND_DIST / "index.html"
        if index_file.exists():
            return FileResponse(index_file)
        raise HTTPException(status_code=404, detail="Frontend build not found")
    

    @app.get("/")
    def home():
        return{
            "status":"success",
            "message":"dating app api is running"
        }
