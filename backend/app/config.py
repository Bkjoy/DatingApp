"""Application configuration loaded from backend/.env and environment variables."""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path
from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BACKEND_DIR / ".env")


def _split_csv(value: str) -> list[str]:
    return [item.strip().lower() for item in value.split(",") if item.strip()]


@dataclass(frozen=True)
class Settings:
    app_name: str
    site_tagline: str
    allowed_email_domains: list[str]
    admin_emails: list[str]
    cors_origins: list[str]
    smtp_host: str
    smtp_port: int
    smtp_user: str
    smtp_password: str
    smtp_from: str
    smtp_use_tls: bool
    dev_log_otp: bool
    require_email_verification: bool

    @property
    def smtp_configured(self) -> bool:
        return bool(self.smtp_host)


def load_settings() -> Settings:
    """Load current runtime settings from environment variables."""
    tagline = os.getenv("SITE_TAGLINE", "").strip() or os.getenv("COLLEGE_NAME", "").strip()
    domains_raw = os.getenv("ALLOWED_EMAIL_DOMAINS", "").strip() or os.getenv("ALLOWED_EDU_DOMAINS", "").strip()
    cors_origins = [
        o.strip()
        for o in os.getenv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",")
        if o.strip()
    ]
    render_url = os.getenv("RENDER_EXTERNAL_URL", "").strip().rstrip("/")
    if render_url and render_url not in cors_origins:
        cors_origins.append(render_url)

    return Settings(
        app_name=os.getenv("APP_NAME", "Spark").strip() or "Spark",
        site_tagline=tagline,
        allowed_email_domains=_split_csv(domains_raw),
        admin_emails=_split_csv(os.getenv("ADMIN_EMAILS", "")),
        cors_origins=cors_origins,
        smtp_host=os.getenv("SMTP_HOST", "").strip(),
        smtp_port=int(os.getenv("SMTP_PORT", "587")),
        smtp_user=os.getenv("SMTP_USER", "").strip(),
        smtp_password=os.getenv("SMTP_PASSWORD", "").strip(),
        smtp_from=os.getenv("SMTP_FROM", "noreply@sparkdating.app").strip(),
        smtp_use_tls=os.getenv("SMTP_USE_TLS", "true").lower() in {"1", "true", "yes"},
        dev_log_otp=os.getenv("DEV_LOG_OTP", "true").lower() in {"1", "true", "yes"},
        require_email_verification=os.getenv("REQUIRE_EMAIL_VERIFICATION", "false").lower() in {"1", "true", "yes"},
    )


def get_runtime_site_settings(conn) -> dict:
    """Return effective site settings, merging DB overrides over env defaults."""
    base = load_settings()
    rows = conn.execute("SELECT key, value FROM site_settings").fetchall()
    overrides = {r["key"]: r["value"] for r in rows}

    app_name = overrides.get("app_name", base.app_name).strip() or base.app_name
    site_tagline = overrides.get("site_tagline", base.site_tagline)
    if "require_email_verification" in overrides:
        req_verify = overrides["require_email_verification"].lower() in {"1", "true", "yes"}
    else:
        req_verify = base.require_email_verification

    return {
        "app_name": app_name,
        "site_tagline": site_tagline,
        "allowed_domains": base.allowed_email_domains,
        "smtp_configured": base.smtp_configured,
        "require_email_verification": req_verify,
    }
