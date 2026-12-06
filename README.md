# Spark — Modern Dating Web App

A real-world dating web application built with **FastAPI + WebSockets + SQLite** and a **React (Vite) SPA**, open for anyone to join and use.

## Features
- **Instant Sign-In**: Anyone can sign in with any email address (`REQUIRE_EMAIL_VERIFICATION=false` by default), with optional 6-digit OTP verification via SMTP.
- **Profiles & Photo Uploads**: Name, age, pronouns, gender, dating preference, city/location, work/study headline, bio, interests, and photo uploads.
- **Discovery & Mutual Matching**: Filter by city, age range, or keywords, ranked by shared interests and location, with real-time match notifications.
- **Live WebSocket Chat**: Private real-time messaging once two members mutually match, with report, block, and unmatch controls.
- **Moderation Console (`/admin`)**: Password-protected Owner Portal where you choose your own password on first visit and can view, create, edit, suspend, or delete any member profile, match, message, report, or site setting.

## Optional Configuration

1. Copy the environment template:
   ```bash
   cp backend/.env.example backend/.env
   ```
2. Edit `backend/.env`:
   - `APP_NAME` & `SITE_TAGLINE`: Customize branding.
   - `ALLOWED_EMAIL_DOMAINS`: Leave empty to allow any email address, or restrict to specific domains.
   - `ADMIN_EMAILS`: Comma-separated admin email(s) who see the Moderation Console.
   - `REQUIRE_EMAIL_VERIFICATION`: `false` by default for instant sign-in; set `true` with `SMTP_*` settings to require OTP email verification.

## Run Locally

```bash
./start.sh
```

Then open **http://localhost:5173**.

## Production Build

```bash
cd frontend && npm run build
cd ../backend && ../venv/bin/uvicorn app.main:app --host 0.0.0.0 --port 8000
```
