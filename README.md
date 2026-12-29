# JobNova AI

> **Your Future, Your Career, Your Success.**

JobNova AI is an AI-powered job application assistant designed for students, fresh graduates, and job seekers. It combines a persistent career chatbot with resume building, resume analysis, cover letter generation, job description matching, interactive mock interview preparation, and secure SQLite account management.

> **Deployment Status:** JobNova AI is **prepared for GitHub synchronization and external production deployment**. See [`DEPLOYMENT.md`](./DEPLOYMENT.md) for persistent-disk hosting steps. It has **not** yet been pushed to GitHub or deployed to an external host.

---

## Main Objectives

1. Provide honest, practical career assistance for students, freshers, and early-career applicants without inventing qualifications or promising guaranteed hiring outcomes.
2. Centralize the full job application workflow—chat guidance, resume drafting/review, cover letter generation, JD matching, and mock interview practice—in one responsive workspace.
3. Keep user accounts, documents, and server-side AI credentials protected with salted password hashing, hashed session tokens, strict per-user isolation, and zero secrets in client bundles.

---

## Technology Stack

| Layer | Primary Edition (Root) | Standalone Edition (`JobNova/`) |
| --- | --- | --- |
| **Frontend** | React 19, TypeScript, Tailwind CSS v4, Lucide icons, Vite 8 | Vanilla HTML, CSS, JavaScript |
| **Backend** | Node.js `>=22.18.0`, Express 4 (`server.ts`) | Python 3.11+, Flask 3, Gunicorn |
| **AI Integration** | Google Gemini via `@google/genai` (server-side only) | Gemini / OpenAI HTTPS API (server-side only) |
| **Database** | SQLite via Node 22 `node:sqlite` (WAL mode, FK enforced) | SQLite via Python `sqlite3` (WAL mode, FK enforced) |
| **Documents & PDF** | `pdfkit` (PDF export), `unpdf` + `mammoth` (PDF/DOCX text extraction) | `reportlab` (PDF export), `pypdf` + `python-docx` |
| **Authentication** | Salted `scrypt` (`N=16384, r=8, p=1`) + SHA-256 session tokens in memory | Same compatible schema & hash format |

---

## Features

- **Modern Welcome Page:** Dedicated landing experience introducing JobNova AI with a prominent "Get Started" CTA, interactive feature showcase, and smooth transition into the authenticated workspace.
- **AI Career & Resume Chatbot:** Specialized Gemini career assistant with persistent SQLite chat history, safe Markdown formatting, and an integrated **(+)** attachment button in the message composer supporting multi-file uploads (PDF, DOCX, DOC, TXT text extraction and JPG/JPEG/PNG/WEBP multimodal image understanding).
- **AI Resume Builder:** Supports Fresher, Student, Experienced, Internship, and Technical resumes; structured sections; AI-assisted drafting; live preview templates; SQLite persistence; and downloadable PDF export.
- **AI Resume Analyzer:** Validated PDF/DOCX uploads (max 5 MB, signature/ZIP-entry checks), text extraction with contact-identifier redaction before AI review, transparent numerical ATS compatibility score out of 100 (weighted across Resume Sections, Skills, Formatting, Readability, and optional Job-Description Keyword Matching), structured section/grammar/skill feedback, and clear non-guarantee disclaimers.
- **AI Cover Letter Generator:** Job-tailored letters with 18 predefined job role presets grounded strictly in user-provided details and the pasted job description (with one automatic retry on transient Gemini `503` responses), editable output, copy-to-clipboard, SQLite history, and PDF download.
- **AI Job Description Analyzer:** Includes 16 predefined job description templates, extracts job title, company info, qualifications, technical/soft skills, responsibilities, experience, keywords, and requirements; explains difficult terms; and compares JDs with uploaded resumes.
- **AI Interview Preparation:** HR, Technical, Fresher, BCA, Software Developer, and Data Analyst categories; generated questions with key points, sample answers, prep tips, interactive mock interviews, constructive feedback, honest non-guarantee disclaimers, and one automatic retry on transient Gemini `503` responses.
- **Admin Console & RBAC:** Separate administrator login/bootstrap flow (`#admin`), dashboard KPIs and charts, user management (status/role updates), feedback review, AI usage analytics, activity audit logs, and application settings.
- **Authentication & User Isolation:** Registration, login, logout (immediate client state clear + server token revocation), profile management, password updates (revoking other sessions), active session management, and per-user data isolation (`401`/`403`).
- **Production Hardening:** SQLite WAL mode with busy timeouts, security response headers (`nosniff`, `Referrer-Policy`, `Permissions-Policy`, HSTS in production, `Cache-Control: no-store` on auth routes), disabled `x-powered-by`, auth rate limiting, safe JSON error handling, and responsive desktop/tablet/mobile UI (`360px`–`1920px`).

---

## Project Structure

```text
.
├── .env.example                 # Express/React environment variable template (no secrets)
├── .gitignore                   # Excludes secrets, DBs, uploads, build output, QA artifacts
├── DEPLOYMENT.md                # Production deployment guide (Node 22 & Flask/Gunicorn)
├── README.md                    # Project overview, setup, and verification summary
├── index.html                   # React HTML entry point
├── metadata.json                # Application metadata
├── package.json                 # Node >=22.18.0 config and scripts (dev, build, start, lint)
├── server.ts                    # Express API + SQLite + Gemini + static dist/ server
├── tsconfig.json                # TypeScript configuration
├── vite.config.ts               # Vite bundler configuration
├── src/                         # React + Tailwind CSS frontend
│   ├── App.tsx                  # App shell, navigation, auth state, and workspace routing
│   ├── index.css                # Tailwind CSS global styles
│   ├── main.tsx                 # React entry point
│   ├── components/
│   │   ├── AdminCharts.tsx
│   │   ├── AdminLogin.tsx
│   │   ├── AdminPanel.tsx
│   │   ├── AuthGate.tsx
│   │   ├── ChatWorkspace.tsx
│   │   ├── CoverLetterWorkspace.tsx
│   │   ├── FeedbackCard.tsx
│   │   ├── InterviewPrepWorkspace.tsx
│   │   ├── JdAnalyzerWorkspace.tsx
│   │   ├── ProfileWorkspace.tsx
│   │   ├── ResumeAnalyzerWorkspace.tsx
│   │   ├── ResumeBuilderWorkspace.tsx
│   │   └── WelcomePage.tsx
│   ├── db/
│   │   └── sqliteAuth.ts        # Node 22 node:sqlite schema, scrypt hashing, sessions
│   ├── lib/
│   │   ├── adminAuthClient.ts   # In-memory admin token & fetch helper
│   │   └── authClient.ts        # In-memory token & authenticated fetch helper (authFetch)
│   └── server/
│       └── adminRoutes.ts       # Admin RBAC endpoints, feedback, audit logs & settings
└── JobNova/                     # Standalone Flask + Vanilla HTML/CSS/JS edition
    ├── .env.example             # Flask environment variable template (no secrets)
    ├── .gitignore               # Standalone exclusions for secrets, DBs, uploads
    ├── Procfile                 # Gunicorn production start command
    ├── README.md
    ├── backend/
    │   ├── app.py               # Flask app factory, auth guard, security headers, routes
    │   ├── wsgi.py              # Gunicorn WSGI entry point
    │   ├── requirements.txt     # Pinned Python dependencies (includes gunicorn)
    │   ├── database.py          # SQLite connection (WAL, FK, busy_timeout) & migrations
    │   ├── auth_service.py      # scrypt hashing, sessions, profile & URL validation
    │   ├── ai_service.py        # Gemini/OpenAI career chat client
    │   ├── resume_service.py
    │   ├── resume_analyzer_service.py
    │   ├── cover_letter_service.py
    │   ├── jd_analyzer_service.py
    │   ├── interview_service.py
    │   └── pdf_service.py       # ReportLab PDF generation
    ├── frontend/
    │   ├── index.html
    │   ├── style.css
    │   ├── auth.js
    │   ├── script.js
    │   ├── resume-builder.js
    │   ├── resume-analyzer.js
    │   ├── cover-letter.js
    │   ├── jd-analyzer.js
    │   └── interview-prep.js
    ├── database/                # Local SQLite directory (gitignored)
    └── uploads/                 # Local upload directory (gitignored)
```

---

## Installation

### Prerequisites
- **Node.js `22.18+`** (tested on `v22.24.0`) and **npm `10+`**
- A server-side **Gemini API key**
- *(Optional, standalone Flask edition)* **Python `3.11+`** with `python3-venv` and `pip`

### Install Dependencies (Primary Express + React App)

```bash
npm install
```

*(Uses `package.json` with `bun.lock` present; generate `package-lock.json` via `npm i --package-lock-only` if your CI host requires `npm ci`.)*

---

## Environment Configuration

Copy the template and configure your values locally (never commit `.env`):

```bash
cp .env.example .env
```

| Variable | Example / Default | Required | Description |
| --- | --- | --- | --- |
| `NODE_ENV` | `production` | Yes (prod) | Serves built `dist/` bundle and enables HSTS header |
| `PORT` | `3000` | No | Server listening port (binds `0.0.0.0`) |
| `APP_URL` | `https://your-domain.com` | No | Public application URL |
| `GEMINI_API_KEY` | *(secret)* | Yes | Server-side Gemini API key (also accepts `AI_API_KEY`) |
| `AI_MODEL` | `gemini-3.5-flash-lite` | No | Gemini model identifier |
| `AI_TIMEOUT_SECONDS` | `25` | No | Outbound AI timeout |
| `AI_MAX_HISTORY_MESSAGES` | `12` | No | Multi-turn context message limit |
| `DATABASE_PATH` | `database/jobnova.db` | Yes (prod) | Relative to `JobNova/`, or absolute path on persistent disk (e.g. `/data/jobnova.db`) |

Never place API keys in `VITE_*` variables or frontend files.

---

## Local Development

### Express + React (Primary)

```bash
npm run dev
```

Starts Express with Vite middleware on `http://localhost:3000`. Verify health at `GET http://localhost:3000/api/health`.

### Type Check & Production Build

```bash
npm run lint
npm run build
NODE_ENV=production npm start
```

### Standalone Flask (Optional)

```bash
cd JobNova
cp .env.example .env      # Set SECRET_KEY and AI_API_KEY
python3 -m venv .venv && source .venv/bin/activate
pip install -r backend/requirements.txt
gunicorn --chdir backend --bind 0.0.0.0:5000 --workers 2 --timeout 60 wsgi:app
```

---

## Deployment Instructions

Full platform instructions are documented in [`DEPLOYMENT.md`](./DEPLOYMENT.md). Summary for **Render** or **Railway**:

1. Push the repository to GitHub (verify `.env`, `*.db`, `*.db-wal`, `*.db-shm`, `JobNova/uploads/*`, and temporary QA directories are excluded).
2. Create a **Node.js Web Service** (`>=22.18.0`) with a **persistent disk** mounted at `/data`.
3. Set `NODE_ENV=production`, `PORT=3000`, `GEMINI_API_KEY=<secret>`, and `DATABASE_PATH=/data/jobnova.db` in the host's private environment settings.
4. Configure Build Command `npm ci && npm run build`, Start Command `npm start`, and Health Check Path `/api/health`.
5. After launch over HTTPS, verify registration, login, AI tools, PDF exports, security headers, and logout using the checklist in `DEPLOYMENT.md`.

---

## Verification Summary (Stages 10–18)

- **Build & Static Checks:** `npm run build`, `npm run lint` (`tsc --noEmit`), `node --check JobNova/frontend/script.js`, and `python3 -m py_compile JobNova/backend/*.py` passed.
- **Security & Git Hygiene:** Zero hardcoded secrets matched across source files; `.gitignore` and `JobNova/.gitignore` exclude `.env*` (keeping `*.example`), private keys/certs, SQLite DB/WAL/SHM/backup files, user uploads, Playwright logs, and QA screenshots.
- **Production Smoke Check:** Verified `NODE_ENV=production node server.ts` on Node `v22.24.0` with isolated temp DB (`GET /api/health` → `200`, `dist/` serving → `200`, security headers present, `x-powered-by` removed, DB file not served statically, unauthenticated API routes → `401`).
- **Interactive Browser QA:** Verified in Playwright Chromium across desktop (`1920×1080`, `1366×768`, `1280×720`), tablet (`768×1024`, `820×1180`), and mobile (`360×800`, `375×812`, `390×844`, `430×932`) with zero horizontal overflow, clean PDF downloads, copy-to-clipboard, safe quoted italic Markdown, and clean logout without stale state races.
- **AI Reliability:** Single `800ms` retry on transient Gemini `503` verified for Cover Letter Generation and Interview Preparation (no retry on `400`, `429`, `AbortError`, or malformed JSON; no duplicate DB records).

---

## Known Limitations

- **External hosting & GitHub push:** Not yet pushed to GitHub or deployed externally; requires your repository/host credentials.
- **In-memory browser session tokens:** Tokens stay strictly in JS memory for XSS safety, so a full page reload prompts sign-in again.
- **In-memory auth rate limiter:** Resets on restart and runs per process; use a shared store or edge WAF when scaling beyond one node.
- **Single-node SQLite:** Requires persistent disk storage; migrate to PostgreSQL before horizontal multi-replica scaling.
- **Standalone Flask runtime check:** Python syntax passed (`py_compile`), while live venv/Gunicorn testing requires an environment with `python3-venv` and `pip`.
- **Chat file attachment limits:** Supports up to 5 files per message (max 5 MB each) across PDF, DOCX, DOC, TXT, JPG, JPEG, PNG, and WEBP.
