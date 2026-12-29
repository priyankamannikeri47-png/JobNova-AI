# JobNova AI — Production Deployment Guide

This guide covers deploying **JobNova AI** using either supported runtime:

1. **Primary Full-Stack App (Node.js 22 + Express + React/Vite)** — root directory (recommended for Cloud Run, Render, Railway, Fly.io, or a Linux VPS).
2. **Standalone Flask App (Python 3.11+ + Gunicorn + Vanilla Frontend)** — `JobNova/` directory.

Both runtimes share the same SQLite schema (`JobNova/database/jobnova.db`), `scrypt$16384$8$1` password hashes, and SHA-256 hashed session tokens.

---

## Pre-Deployment Checklist

- [ ] Provision a **persistent volume / disk** for `DATABASE_PATH` (do not rely on ephemeral container storage for SQLite in production).
- [ ] Generate a strong secret key for Flask (`python3 -c "import secrets; print(secrets.token_hex(32))"`).
- [ ] Configure `GEMINI_API_KEY` (or `AI_API_KEY`) strictly in the host's server-side secrets manager — never commit `.env` files or expose keys in client-side variables (`VITE_*`).
- [ ] Enable HTTPS at the hosting platform or reverse proxy (required so `Strict-Transport-Security` and Bearer tokens remain protected in transit).
- [ ] Keep `FLASK_DEBUG=false` and `NODE_ENV=production`.
- [ ] Confirm health check endpoint `/api/health` returns HTTP `200`.

## Vercel Compatibility & Recommended Architecture

Can the full JobNova project deploy directly to Vercel alone? **No.**

- **Frontend (`React 19 + Vite 8 + Tailwind CSS` -> `dist/`):** Deploys cleanly on **Vercel** (`vercel.json` is configured for Vite static builds + SPA fallback).
- **Backend (`server.ts` Express + `node:sqlite` + `multer` + `unpdf`/`mammoth`/`pdfkit`):** **Cannot** safely run on Vercel Serverless Functions because:
  1. **SQLite persistence (`JobNova/database/jobnova.db`):** Vercel serverless filesystems are ephemeral and stateless across cold starts/invocations, which breaks WAL-mode SQLite (`PRAGMA journal_mode = WAL`) and loses users, sessions, chat history, resumes, cover letters, analyses, and admin logs.
  2. **Upload payload limits:** Vercel Serverless Functions enforce a **4.5 MB** payload cap, while JobNova supports **5 MB** PDF/DOCX uploads and up to **5 x 5 MB** multimodal chat attachments.
  3. **Long-lived Node 22 runtime:** `server.ts` runs as a persistent Node `>=22.18.0` Express process with `node:sqlite`, in-memory auth rate limiting, and `25–30s` Gemini SDK requests.

### Safest Deployment Architecture

1. **Option A — Split Hosting (Frontend on Vercel + Backend on Render / Railway):**
   - Host the static React/Vite frontend (`dist/`) on **Vercel** (`VITE_API_BASE_URL=https://your-backend.onrender.com`).
   - Host the Express + SQLite backend (`npm start` / `node server.ts`) on **Render** or **Railway** with a **persistent disk** mounted at `/data` (`DATABASE_PATH=/data/jobnova.db`, `CORS_ORIGIN=https://your-app.vercel.app`).
2. **Option B — Single-Host Full-Stack (Render / Railway / Fly.io / VPS):**
   - Deploy both `dist/` and `server.ts` together on one Node `>=22.18.0` host with a persistent disk (no CORS configuration needed because `/api/*` is same-origin).

---

## Option A: Vercel (Frontend) + Render / Railway (Backend)

### Step 1: Deploy Express + SQLite Backend (Render or Railway)

1. Connect your GitHub repository as a **Web Service** (`Node >= 22.18.0`).
2. Attach a **Persistent Disk** mounted at `/data` (at least 1 GB).
3. Configure commands:
   - **Build Command:** `npm install && npm run build` *(or `npm install`)*
   - **Start Command:** `npm start` *(runs `node server.ts` on Node 22.18+)*
   - **Health Check Path:** `/api/health`
4. Set server-side environment variables (never expose in `VITE_*`):
   - `NODE_ENV=production`
   - `PORT=3000`
   - `GEMINI_API_KEY=<your-gemini-api-key>`
   - `AI_MODEL=gemini-3.5-flash-lite`
   - `DATABASE_PATH=/data/jobnova.db`
   - `CORS_ORIGIN=https://your-vercel-app.vercel.app` *(update after Step 2 if URL changes)*
   - Optional: `ADMIN_EMAIL` and `ADMIN_PASSWORD` (otherwise use the one-time `#admin` setup UI after first boot)

### Step 2: Deploy React + Vite Frontend on Vercel

1. Import the same GitHub repository in **Vercel** (`vercel.json` is already configured).
2. Confirm settings:
   - **Framework Preset:** Vite
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
3. Add the single frontend build-time variable in **Vercel -> Project Settings -> Environment Variables**:
   - `VITE_API_BASE_URL=https://your-backend-service.onrender.com` *(exact HTTPS URL from Step 1, no trailing slash)*
4. Deploy on Vercel, then copy the live Vercel HTTPS URL back into the backend's `CORS_ORIGIN` variable and redeploy/restart the backend so CORS headers match cleanly.

---

## Option 1: Single-Host Express + React (Node.js 22+)

### Build & Start Commands

- **Install:** `npm ci`
- **Build:** `npm run build` (outputs static bundle to `dist/`)
- **Start:** `npm start` (runs `node server.ts` natively on Node.js 22.24+)

### Required Environment Variables

| Variable | Example / Default | Purpose |
| --- | --- | --- |
| `NODE_ENV` | `production` | Serves built `dist/` assets, enables HSTS header |
| `PORT` | `3000` | Listening port (bound to `0.0.0.0`) |
| `GEMINI_API_KEY` | *(secret)* | Server-side Gemini API key (also accepts `AI_API_KEY`) |
| `AI_MODEL` | `gemini-3.5-flash-lite` | Configurable Gemini model ID |
| `AI_TIMEOUT_SECONDS` | `25` | Outbound AI request timeout |
| `AI_MAX_HISTORY_MESSAGES` | `12` | Multi-turn context window sent to the model |
| `DATABASE_PATH` | `/data/jobnova.db` | Absolute path on persistent disk (defaults to `JobNova/database/jobnova.db`) |
| `APP_URL` | `https://your-domain.com` | Public base URL |

### Node.js Version Note

`package.json` uses `"start": "node server.ts"`, which requires Node.js **22.18+** (tested on **22.24.0**) with built-in TypeScript stripping and `node:sqlite` (`DatabaseSync`). On older Node versions, install and use `npx tsx server.ts` instead.

### Hosting Steps (Cloud Run / Render / Railway / VPS)

1. Push the repository to your Git host (verify `.env`, `*.db`, and `JobNova/uploads/*` are ignored).
2. Mount a persistent disk (e.g., `/data`) and set `DATABASE_PATH=/data/jobnova.db`.
3. Set the environment variables above in your host's secrets/env panel.
4. Set build command to `npm ci && npm run build` and start command to `npm start`.
5. Configure the platform health check path to `GET /api/health`.
6. Once live, complete the **Post-Deployment Verification** below.

---

## Option 2: Deploy Standalone Flask + Gunicorn (Python 3.11+)

Use the `JobNova/` folder as your service root directory.

### Build & Start Commands

- **Install:** `pip install -r backend/requirements.txt`
- **Start:** `gunicorn --chdir backend --bind 0.0.0.0:${PORT:-5000} --workers ${GUNICORN_WORKERS:-2} --timeout ${GUNICORN_TIMEOUT:-60} --access-logfile - --error-logfile - wsgi:app`
  *(Included ready-to-use in `JobNova/Procfile` and `JobNova/backend/wsgi.py`.)*

### Required Environment Variables

| Variable | Example / Default | Purpose |
| --- | --- | --- |
| `FLASK_ENV` | `production` | Enables HSTS security header |
| `FLASK_DEBUG` | `false` | Must remain `false` in production |
| `SECRET_KEY` | *(64-hex random secret)* | Flask application secret key |
| `HOST` | `0.0.0.0` | Listen interface |
| `PORT` | `5000` | Listen port |
| `GUNICORN_WORKERS` | `2` | Worker processes (keep low for SQLite) |
| `GUNICORN_TIMEOUT` | `60` | Covers AI response generation latency |
| `DATABASE_PATH` | `/data/jobnova.db` | Persistent disk path for SQLite |
| `UPLOAD_FOLDER` | `/data/uploads` | Persistent directory outside static web root |
| `AI_PROVIDER` | `gemini` | `gemini` or `openai` |
| `AI_API_KEY` | *(secret)* | Server-side AI API key |
| `AI_MODEL` | `gemini-3.5-flash-lite` | Model identifier |

---

## Database & Backup Strategy

- Both runtimes enable `PRAGMA foreign_keys = ON`, `PRAGMA journal_mode = WAL`, `PRAGMA busy_timeout = 5000`, and `PRAGMA synchronous = NORMAL`.
- For single-node SQLite deployments, run a daily backup using SQLite's online backup API (safe while WAL mode is active):
  ```bash
  sqlite3 /data/jobnova.db ".backup '/backups/jobnova-$(date +%F).db'"
  ```
- **Scaling Note:** SQLite is ideal for single-instance deployments with moderate traffic. If you scale horizontally to multiple replicas or high concurrent write volume, migrate persistence to a managed relational database (PostgreSQL).

---

## Security Controls Configured

- Passwords hashed with salted `scrypt` (`N=16384, r=8, p=1, dklen=64`) and verified in constant time.
- Raw session tokens are returned over HTTPS and held strictly in client memory (never persisted to `localStorage`/`sessionStorage`); SQLite stores only SHA-256 `token_hash` values with 24-hour expiration.
- Bearer auth middleware enforces `401` on all private `/api/*` endpoints and `403` on cross-user access checks.
- Auth endpoints enforce `Cache-Control: no-store`; Express also applies IP-based in-memory rate limiting (`30` requests / 15 min) on login and registration.
- Security response headers enabled on both backends (`X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`, and `Strict-Transport-Security` in production).
- `x-powered-by` disabled on Express; `trust proxy` enabled for reverse-proxy deployments; global error handlers return generic JSON messages without stack traces.
- Resume/JD uploads validate extension (`.pdf`, `.docx`), 5 MB size cap, and file header bytes (`%PDF-` for PDF).

---

## Post-Deployment Verification

After actually deploying to your target host:

1. `GET https://your-domain.com/api/health` returns `200` with `database.connected: true` and `ai_integration.configured: true`.
2. Unauthenticated `GET /api/profile` returns `401`.
3. Register a test user, sign out, sign back in, and verify persistence across a server restart.
4. Send a chat message and verify a real AI reply is returned and saved.
5. Generate and download both a Resume PDF and Cover Letter PDF.
6. Upload a valid PDF resume in Resume Analyzer and confirm a `.txt` or spoofed `.pdf` is rejected (`400`).
7. Run a Job Description analysis and an Interview Prep question pack + mock answer evaluation.
8. Delete the temporary test user once verified.
