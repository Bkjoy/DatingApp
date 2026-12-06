"""SMTP email delivery for college OTP verification."""

from __future__ import annotations

import logging
import smtplib
from email.message import EmailMessage

from .config import load_settings

logger = logging.getLogger("campusspark.email")


def send_otp_email(recipient_email: str, code: str) -> bool:
    """Send a 6-digit OTP email via SMTP, or log to backend console if SMTP is unconfigured.

    Returns True if delivered via SMTP, False if logged in local dev mode.
    """
    settings = load_settings()
    app_name = settings.app_name

    if not settings.smtp_configured:
        if settings.dev_log_otp:
            logger.warning(
                "[SMTP NOT CONFIGURED] Verification OTP for %s is: %s (configure SMTP_HOST in backend/.env for real email delivery)",
                recipient_email,
                code,
            )
            return False
        raise RuntimeError("Email delivery is not configured on the server.")

    msg = EmailMessage()
    msg["Subject"] = f"Your {app_name} verification code: {code}"
    msg["From"] = settings.smtp_from
    msg["To"] = recipient_email
    msg.set_content(
        f"Welcome to {app_name}!\n\n"
        f"Your 6-digit verification code is: {code}\n\n"
        f"This code expires in 10 minutes. If you did not request this, you can safely ignore this email.\n"
    )
    msg.add_alternative(
        f"""
        <div style="font-family:Inter,Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;border:1px solid #e5e7eb;border-radius:14px;">
          <h2 style="margin:0 0 8px;color:#111827;">{app_name}</h2>
          <p style="color:#4b5563;font-size:15px;line-height:1.5;">
            Enter this verification code to sign in to your account:
          </p>
          <div style="margin:20px 0;padding:14px;text-align:center;font-size:28px;font-weight:800;letter-spacing:6px;background:#fff1f2;color:#e11d48;border-radius:10px;">
            {code}
          </div>
          <p style="color:#6b7280;font-size:13px;margin:0;">
            This code expires in 10 minutes. Never share it with anyone.
          </p>
        </div>
        """,
        subtype="html",
    )

    with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=10) as server:
        if settings.smtp_use_tls:
            server.starttls()
        if settings.smtp_user:
            server.login(settings.smtp_user, settings.smtp_password)
        server.send_message(msg)

    return True
