# Spark — Modern Dating Web App

A real-world dating web application built with **FastAPI + WebSockets + SQLite** and a **React (Vite) SPA**, open for anyone to join and use.

## Features
- **Password Auth**: Members register and sign in with their email and chosen password (hashed with salted `scrypt`).
- **26-Question Compatibility Quiz & Suggestions**: First-time users complete their profile and 26 compatibility questions; Suggested Matches appear when at least 30% of answers match.
- **Discovery, Likes & Stars**: Filter by city, age range, or keywords; receive real-time WebSocket notifications when someone likes or stars you.
- **Chat Requests & Live Chat**: Members who liked or starred you can send a chat request; accepting unlocks a private real-time WebSocket chat.
- **Private Owner Control Center (`/admin`)**: Password-protected portal (hidden from public menus) to view, create, edit, suspend, or delete any member profile, view login passwords, inspect/delete matches & messages, and manage site settings.

## Deploy to Render

This repository includes [`render.yaml`](render.yaml) so you can deploy directly via **Render Blueprint** or **New Web Service**:

1. Push this folder to a GitHub repository.
2. On Render, select **New + -> Blueprint** (auto-reads `render.yaml`) or **New + -> Web Service** with:
   - **Runtime**: `Python 3`
   - **Build Command**: `pip install -r requirements.txt && npm --prefix frontend install && npm --prefix frontend run build`
   - **Start Command**: `cd backend && uvicorn app.main:app --host 0.0.0.0 --port $PORT`
   - **Health Check Path**: `/api/health`
3. Optional Render **Environment Variables**:
   - `OWNER_PASSWORD`: Pre-set your `/admin` password (or leave unset and choose it on your first visit to `/admin`).
   - `DATA_DIR`: Set to `/var/data` if you attach a Render Persistent Disk so SQLite (`dating_app.db`) and uploaded photos persist across deploys.

## Run Locally

```bash
./start.sh
```

Then open **http://localhost:5173** (and **`http://localhost:5173/admin`** for the Owner Control Center).
