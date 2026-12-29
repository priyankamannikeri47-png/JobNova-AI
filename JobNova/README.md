# JobNova AI

JobNova AI is an AI-powered job application helper chatbot designed for students, fresh graduates, and job seekers preparing resumes, cover letters, and interview responses.

## Stage 1 Scope — Project Setup & Foundation

This initial stage establishes the project architecture, Flask backend, SQLite database layer, static frontend integration, and environment configuration:

- Organized `JobNova/` directory structure
- Flask backend (`backend/app.py`) serving static frontend assets and JSON API routes
- SQLite database module (`backend/database.py`) creating `chat_sessions`, `chat_messages`, and `uploaded_resumes` tables
- Frontend foundation (`frontend/index.html`, `frontend/style.css`, `frontend/script.js`)
- Environment template (`.env.example`) prepared for Stage 2 AI API integration

## Project Structure

```text
JobNova/
├── frontend/
│   ├── index.html
│   ├── style.css
│   └── script.js
├── backend/
│   ├── app.py
│   ├── requirements.txt
│   └── database.py
├── uploads/
├── database/
├── .env.example
├── .gitignore
└── README.md
```

## Prerequisites

- Python 3.10 or higher
- `pip` package manager

## Setup Instructions

1. **Navigate to the project directory**

   ```bash
   cd JobNova
   ```

2. **Create and activate a virtual environment**

   ```bash
   python3 -m venv .venv
   source .venv/bin/activate   # On Windows: .venv\Scripts\activate
   ```

3. **Install backend dependencies**

   ```bash
   pip install -r backend/requirements.txt
   ```

4. **Configure environment variables**

   Copy `.env.example` to `.env` and update values as needed (do not commit `.env` to version control):

   ```bash
   cp .env.example .env
   ```

5. **Run the Flask application**

   ```bash
   python backend/app.py
   ```

6. **Verify the running server**

   - Open `http://127.0.0.1:5000` in your browser to view the JobNova AI workspace.
   - Check `http://127.0.0.1:5000/api/health` to confirm Flask and SQLite connectivity.

## Environment Variables

| Variable | Description | Default |
| --- | --- | --- |
| `FLASK_ENV` | Flask runtime environment | `development` |
| `FLASK_DEBUG` | Enable debug mode (`true`/`false`) | `true` |
| `SECRET_KEY` | Flask session secret key | Random dev key |
| `HOST` | Server bind host | `127.0.0.1` |
| `PORT` | Server port | `5000` |
| `DATABASE_PATH` | SQLite database file path | `database/jobnova.db` |
| `UPLOAD_FOLDER` | Directory for uploaded resumes | `uploads` |
| `AI_PROVIDER` | AI provider identifier (`gemini` or `openai`) | `gemini` |
| `AI_API_KEY` | AI API key loaded from `.env` (or `GEMINI_API_KEY` fallback for Gemini) | Unset |
| `AI_MODEL` | AI model identifier | `gemini-3.5-flash-lite` |
| `AI_TIMEOUT_SECONDS` | Upstream HTTPS request timeout in seconds (`3–120`) | `25` |
| `AI_MAX_HISTORY_MESSAGES` | Max recent messages sent per turn for context (`2–30`) | `12` |
