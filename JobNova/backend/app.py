"""JobNova AI Flask application entry point (Stage 10: Authentication and Database Integration)."""

from __future__ import annotations

import json
import os
import threading
import time
from pathlib import Path

from dotenv import load_dotenv
from flask import Flask, Response, g, jsonify, request, send_from_directory
from werkzeug.utils import secure_filename

from ai_service import (
    AIServiceError,
    generate_career_reply,
    get_ai_status,
    get_max_history_messages,
)
from auth_service import (
    authenticate_session,
    create_user_session,
    fetch_user_profile,
    get_user_stats,
    hash_password,
    validate_login_payload,
    validate_password_policy,
    validate_profile_payload,
    validate_registration_payload,
    verify_password,
)
from cover_letter_service import (
    generate_cover_letter_content,
    validate_cover_letter_payload,
)
from database import check_db_health, get_db_connection, get_db_path, init_db
from interview_service import (
    EXPERIENCE_LEVELS,
    HONEST_INTERVIEW_DISCLAIMER,
    INTERVIEW_CATEGORIES,
    evaluate_mock_answer,
    generate_interview_pack,
    validate_generate_interview_payload,
)
from jd_analyzer_service import (
    analyze_job_description_with_ai,
    validate_job_description_input,
)
from pdf_service import build_cover_letter_pdf, build_resume_pdf
from resume_analyzer_service import (
    ResumeUploadValidationError,
    analyze_resume_with_ai,
    delete_stored_resume_file,
    extract_resume_text,
    generate_access_token,
    inspect_and_redact_pii,
    store_uploaded_resume_securely,
    validate_uploaded_resume_file,
)
from resume_service import (
    generate_resume_content,
    validate_generated_resume,
    validate_resume_payload,
)

BASE_DIR = Path(__file__).resolve().parent.parent
FRONTEND_DIR = BASE_DIR / "frontend"

MAX_TITLE_LENGTH = 120
MAX_MESSAGE_LENGTH = 10000
MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024  # 5 MB
DEFAULT_TITLES = {"New Career Chat", "New Application Session", "New Conversation"}

ALLOWED_ATTACHMENT_EXTENSIONS = {".pdf", ".docx", ".txt"}
ALLOWED_ATTACHMENT_MIMES = {
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "text/plain",
}

# Load environment variables from JobNova/.env if present
load_dotenv(BASE_DIR / ".env")


def resolve_upload_folder() -> Path:
    """Resolve and ensure the uploads directory exists."""
    configured = os.getenv("UPLOAD_FOLDER", "uploads").strip() or "uploads"
    upload_path = Path(configured)
    if not upload_path.is_absolute():
        upload_path = BASE_DIR / upload_path
    upload_path.mkdir(parents=True, exist_ok=True)
    return upload_path


def derive_session_title(message_text: str) -> str:
    """Generate a concise conversation title from the first user message."""
    first_line = " ".join(message_text.splitlines()[0].split())
    if len(first_line) <= 52:
        return first_line or "New Career Chat"
    truncated = first_line[:52].rsplit(" ", 1)[0].strip()
    return f"{truncated or first_line[:49]}..."


def validate_attachment_metadata(raw_attachment) -> tuple[dict | None, str | None]:
    """Validate optional attachment metadata (PDF, DOCX, TXT up to 5 MB)."""
    if raw_attachment is None:
        return None, None
    if not isinstance(raw_attachment, dict):
        return None, "Invalid attachment metadata format."

    raw_name = str(raw_attachment.get("name", "")).strip()
    safe_name = secure_filename(raw_name)
    if not safe_name:
        return None, "Attachment file name is invalid."

    ext = Path(safe_name).suffix.lower()
    if ext not in ALLOWED_ATTACHMENT_EXTENSIONS:
        return None, "Unsupported attachment format. Allowed types: PDF, DOCX, TXT."

    mime_type = str(raw_attachment.get("type", "")).strip().lower()
    if mime_type and mime_type not in ALLOWED_ATTACHMENT_MIMES:
        return None, "Unsupported attachment MIME type. Allowed types: PDF, DOCX, TXT."

    try:
        size_bytes = int(raw_attachment.get("size", 0))
    except (TypeError, ValueError):
        return None, "Invalid attachment size."

    if size_bytes <= 0:
        return None, "Attachment cannot be empty."
    if size_bytes > MAX_ATTACHMENT_BYTES:
        return None, "Attachment exceeds the 5 MB file size limit."

    return {
        "name": safe_name[:200],
        "mime": mime_type[:120],
        "size": size_bytes,
    }, None


def create_app() -> Flask:
    """Create and configure the Flask application instance."""
    app = Flask(
        __name__,
        static_folder=str(FRONTEND_DIR),
        static_url_path="",
    )

    secret = os.getenv("SECRET_KEY", "").strip()
    app.config["SECRET_KEY"] = secret if secret else os.urandom(24).hex()
    app.config["UPLOAD_FOLDER"] = str(resolve_upload_folder())
    app.config["MAX_CONTENT_LENGTH"] = MAX_ATTACHMENT_BYTES

    init_db()

    PUBLIC_API_ROUTES = {
        ("GET", "/api/health"),
        ("POST", "/api/auth/register"),
        ("POST", "/api/auth/login"),
    }

    AUTH_RATE_WINDOW_SEC = 15 * 60
    AUTH_RATE_MAX_ATTEMPTS = 30
    auth_rate_lock = threading.Lock()
    auth_rate_buckets: dict[str, tuple[int, float]] = {}

    @app.before_request
    def enforce_api_authentication():
        if not request.path.startswith("/api/"):
            return None
        if request.method == "POST" and request.path in {"/api/auth/login", "/api/auth/register"}:
            now = time.monotonic()
            forwarded = request.headers.get("X-Forwarded-For", "").split(",")[0].strip()
            client_ip = forwarded or request.remote_addr or "unknown"
            with auth_rate_lock:
                if len(auth_rate_buckets) > 5000:
                    expired = [k for k, (_, exp) in auth_rate_buckets.items() if exp <= now]
                    for k in expired:
                        auth_rate_buckets.pop(k, None)
                count, reset_at = auth_rate_buckets.get(client_ip, (0, 0.0))
                if reset_at <= now:
                    auth_rate_buckets[client_ip] = (1, now + AUTH_RATE_WINDOW_SEC)
                else:
                    count += 1
                    auth_rate_buckets[client_ip] = (count, reset_at)
                    if count > AUTH_RATE_MAX_ATTEMPTS:
                        retry_after = max(1, int(reset_at - now))
                        return (
                            jsonify(
                                {
                                    "error": "Too many authentication attempts. Please wait a few minutes and try again."
                                }
                            ),
                            429,
                            {"Retry-After": str(retry_after), "Cache-Control": "no-store"},
                        )
        if (request.method, request.path) in PUBLIC_API_ROUTES:
            return None

        conn = get_db_connection()
        try:
            user, session_meta = authenticate_session(
                conn,
                request.headers.get("Authorization", ""),
            )
        finally:
            conn.close()

        if user is None or session_meta is None:
            return (
                jsonify(
                    {
                        "error": "Authentication required. Please sign in to continue.",
                        "code": "auth_required",
                    }
                ),
                401,
                {"Cache-Control": "no-store"},
            )

        g.current_user = user
        g.current_session = session_meta
        return None

    @app.after_request
    def apply_security_headers(response):
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        response.headers.setdefault("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
        if os.getenv("FLASK_ENV", "").strip().lower() == "production":
            response.headers.setdefault(
                "Strict-Transport-Security",
                "max-age=31536000; includeSubDomains",
            )
        if request.path.startswith("/api/auth/") or request.path.startswith("/api/profile"):
            response.headers.setdefault("Cache-Control", "no-store")
        return response

    @app.get("/")
    def serve_index():
        return send_from_directory(app.static_folder, "index.html")

    @app.get("/api/health")
    def api_health():
        db_ok = check_db_health()
        status_code = 200 if db_ok else 503
        return (
            jsonify(
                {
                    "status": "ok" if db_ok else "degraded",
                    "application": "JobNova AI",
                    "stage": "Stage 12 - Production Ready",
                    "environment": os.getenv("FLASK_ENV", "production"),
                    "database": {
                        "connected": db_ok,
                        "engine": "sqlite",
                        "path": str(get_db_path().relative_to(BASE_DIR))
                        if get_db_path().is_relative_to(BASE_DIR)
                        else str(get_db_path()),
                    },
                    "uploads_ready": Path(app.config["UPLOAD_FOLDER"]).is_dir(),
                    "ai_integration": get_ai_status(),
                }
            ),
            status_code,
        )

    # --- Stage 10: Authentication, Sessions, and User Profile ---
    @app.post("/api/auth/register")
    def register_user():
        payload = request.get_json(silent=True)
        normalized, err = validate_registration_payload(payload)
        if err or normalized is None:
            return jsonify({"error": err or "Invalid registration details."}), 400

        pwd_hash = hash_password(normalized["password"])
        user_agent = request.headers.get("User-Agent", "")

        conn = get_db_connection()
        try:
            existing = conn.execute(
                "SELECT id FROM users WHERE email = ?;",
                (normalized["email"],),
            ).fetchone()
            if existing is not None:
                return jsonify({"error": "An account with this email already exists."}), 409

            with conn:
                cur = conn.execute(
                    """
                    INSERT INTO users (email, full_name, password_hash, last_login_at)
                    VALUES (?, ?, ?, datetime('now'));
                    """,
                    (normalized["email"], normalized["fullName"], pwd_hash),
                )
                user_id = cur.lastrowid
                conn.execute(
                    """
                    INSERT INTO user_profiles (user_id, target_role)
                    VALUES (?, ?);
                    """,
                    (user_id, normalized["targetRole"]),
                )
                session_info = create_user_session(conn, user_id, user_agent=user_agent)
                user_row = conn.execute(
                    """
                    SELECT id, email, full_name, created_at, updated_at, last_login_at
                    FROM users WHERE id = ?;
                    """,
                    (user_id,),
                ).fetchone()

            profile = fetch_user_profile(conn, user_id)
            stats = get_user_stats(conn, user_id)
            return (
                jsonify(
                    {
                        "token": session_info["token"],
                        "expiresAt": session_info["expiresAt"],
                        "sessionId": session_info["sessionId"],
                        "user": {
                            "id": user_row["id"],
                            "email": user_row["email"],
                            "fullName": user_row["full_name"],
                            "createdAt": user_row["created_at"],
                            "updatedAt": user_row["updated_at"],
                            "lastLoginAt": user_row["last_login_at"],
                        },
                        "profile": profile,
                        "stats": stats,
                    }
                ),
                201,
                {"Cache-Control": "no-store"},
            )
        finally:
            conn.close()

    @app.post("/api/auth/login")
    def login_user():
        payload = request.get_json(silent=True)
        normalized, err = validate_login_payload(payload)
        if err or normalized is None:
            return jsonify({"error": err or "Invalid login credentials."}), 400

        user_agent = request.headers.get("User-Agent", "")
        conn = get_db_connection()
        try:
            row = conn.execute(
                """
                SELECT id, email, full_name, password_hash, is_active, created_at, updated_at, last_login_at
                FROM users
                WHERE email = ?;
                """,
                (normalized["email"],),
            ).fetchone()

            if row is None or not row["is_active"] or not verify_password(normalized["password"], row["password_hash"]):
                return jsonify({"error": "Invalid email or password."}), 401, {"Cache-Control": "no-store"}

            user_id = row["id"]
            with conn:
                conn.execute(
                    "UPDATE users SET last_login_at = datetime('now'), updated_at = datetime('now') WHERE id = ?;",
                    (user_id,),
                )
                session_info = create_user_session(conn, user_id, user_agent=user_agent)
                refreshed = conn.execute(
                    """
                    SELECT id, email, full_name, created_at, updated_at, last_login_at
                    FROM users WHERE id = ?;
                    """,
                    (user_id,),
                ).fetchone()

            profile = fetch_user_profile(conn, user_id)
            stats = get_user_stats(conn, user_id)
            return (
                jsonify(
                    {
                        "token": session_info["token"],
                        "expiresAt": session_info["expiresAt"],
                        "sessionId": session_info["sessionId"],
                        "user": {
                            "id": refreshed["id"],
                            "email": refreshed["email"],
                            "fullName": refreshed["full_name"],
                            "createdAt": refreshed["created_at"],
                            "updatedAt": refreshed["updated_at"],
                            "lastLoginAt": refreshed["last_login_at"],
                        },
                        "profile": profile,
                        "stats": stats,
                    }
                ),
                200,
                {"Cache-Control": "no-store"},
            )
        finally:
            conn.close()

    @app.post("/api/auth/logout")
    def logout_current_session():
        session_id = g.current_session["id"]
        user_id = g.current_user["id"]
        conn = get_db_connection()
        try:
            with conn:
                conn.execute(
                    """
                    UPDATE user_sessions
                    SET revoked_at = datetime('now')
                    WHERE id = ? AND user_id = ? AND revoked_at IS NULL;
                    """,
                    (session_id, user_id),
                )
            return jsonify({"loggedOut": True}), 200, {"Cache-Control": "no-store"}
        finally:
            conn.close()

    @app.post("/api/auth/logout-all")
    def logout_all_sessions():
        payload = request.get_json(silent=True) or {}
        keep_current = bool(payload.get("keepCurrent", False)) if isinstance(payload, dict) else False
        user_id = g.current_user["id"]
        current_session_id = g.current_session["id"]
        conn = get_db_connection()
        try:
            with conn:
                if keep_current:
                    cur = conn.execute(
                        """
                        UPDATE user_sessions
                        SET revoked_at = datetime('now')
                        WHERE user_id = ? AND id != ? AND revoked_at IS NULL;
                        """,
                        (user_id, current_session_id),
                    )
                else:
                    cur = conn.execute(
                        """
                        UPDATE user_sessions
                        SET revoked_at = datetime('now')
                        WHERE user_id = ? AND revoked_at IS NULL;
                        """,
                        (user_id,),
                    )
            return jsonify({"revokedCount": cur.rowcount}), 200, {"Cache-Control": "no-store"}
        finally:
            conn.close()

    @app.get("/api/auth/me")
    def get_authenticated_user():
        user_id = g.current_user["id"]
        conn = get_db_connection()
        try:
            profile = fetch_user_profile(conn, user_id)
            stats = get_user_stats(conn, user_id)
            return (
                jsonify(
                    {
                        "user": g.current_user,
                        "profile": profile,
                        "session": g.current_session,
                        "stats": stats,
                    }
                ),
                200,
                {"Cache-Control": "no-store"},
            )
        finally:
            conn.close()

    @app.get("/api/auth/sessions")
    def list_auth_sessions():
        user_id = g.current_user["id"]
        current_session_id = g.current_session["id"]
        conn = get_db_connection()
        try:
            rows = conn.execute(
                """
                SELECT id, user_agent, created_at, last_seen_at, expires_at, revoked_at,
                       CASE WHEN revoked_at IS NULL AND datetime(expires_at) > datetime('now') THEN 1 ELSE 0 END AS is_active
                FROM user_sessions
                WHERE user_id = ?
                ORDER BY id DESC
                LIMIT 20;
                """,
                (user_id,),
            ).fetchall()
            items = [
                {
                    "id": r["id"],
                    "userAgent": r["user_agent"] or "Web Browser",
                    "createdAt": r["created_at"],
                    "lastSeenAt": r["last_seen_at"],
                    "expiresAt": r["expires_at"],
                    "revokedAt": r["revoked_at"],
                    "isActive": bool(r["is_active"]),
                    "isCurrent": r["id"] == current_session_id,
                }
                for r in rows
            ]
            return jsonify({"sessions": items}), 200, {"Cache-Control": "no-store"}
        finally:
            conn.close()

    @app.delete("/api/auth/sessions/<int:session_id>")
    def revoke_auth_session(session_id: int):
        user_id = g.current_user["id"]
        conn = get_db_connection()
        try:
            row = conn.execute(
                "SELECT id, user_id FROM user_sessions WHERE id = ?;",
                (session_id,),
            ).fetchone()
            if row is None:
                return jsonify({"error": "Session not found."}), 404
            if row["user_id"] != user_id:
                return jsonify({"error": "Access denied."}), 403
            with conn:
                conn.execute(
                    """
                    UPDATE user_sessions
                    SET revoked_at = COALESCE(revoked_at, datetime('now'))
                    WHERE id = ? AND user_id = ?;
                    """,
                    (session_id, user_id),
                )
            return jsonify({"revoked": True, "sessionId": session_id}), 200, {"Cache-Control": "no-store"}
        finally:
            conn.close()

    @app.put("/api/auth/password")
    def change_user_password():
        payload = request.get_json(silent=True)
        if not isinstance(payload, dict):
            return jsonify({"error": "Request body must be a JSON object."}), 400

        current_pwd = payload.get("currentPassword")
        new_pwd = payload.get("newPassword")
        if not isinstance(current_pwd, str) or not current_pwd:
            return jsonify({"error": "Current password is required."}), 400

        pwd_err = validate_password_policy(new_pwd)
        if pwd_err:
            return jsonify({"error": pwd_err}), 400

        user_id = g.current_user["id"]
        current_session_id = g.current_session["id"]
        conn = get_db_connection()
        try:
            row = conn.execute(
                "SELECT password_hash FROM users WHERE id = ?;",
                (user_id,),
            ).fetchone()
            if row is None or not verify_password(current_pwd, row["password_hash"]):
                return jsonify({"error": "Current password is incorrect."}), 401

            new_hash = hash_password(str(new_pwd))
            with conn:
                conn.execute(
                    "UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?;",
                    (new_hash, user_id),
                )
                conn.execute(
                    """
                    UPDATE user_sessions
                    SET revoked_at = datetime('now')
                    WHERE user_id = ? AND id != ? AND revoked_at IS NULL;
                    """,
                    (user_id, current_session_id),
                )
            return (
                jsonify({"updated": True, "message": "Password updated. Other active sessions were signed out."}),
                200,
                {"Cache-Control": "no-store"},
            )
        finally:
            conn.close()

    @app.get("/api/profile")
    def get_user_profile():
        user_id = g.current_user["id"]
        conn = get_db_connection()
        try:
            profile = fetch_user_profile(conn, user_id)
            stats = get_user_stats(conn, user_id)
            return jsonify({"user": g.current_user, "profile": profile, "stats": stats}), 200, {"Cache-Control": "no-store"}
        finally:
            conn.close()

    @app.put("/api/profile")
    def update_user_profile():
        payload = request.get_json(silent=True)
        normalized, err = validate_profile_payload(payload)
        if err or normalized is None:
            return jsonify({"error": err or "Invalid profile fields."}), 400

        user_id = g.current_user["id"]
        conn = get_db_connection()
        try:
            with conn:
                conn.execute(
                    "UPDATE users SET full_name = ?, updated_at = datetime('now') WHERE id = ?;",
                    (normalized["fullName"], user_id),
                )
                conn.execute(
                    """
                    INSERT INTO user_profiles (
                        user_id, headline, phone, location, education_level, university,
                        graduation_year, target_role, skills_summary, bio, linkedin_url, portfolio_url
                    )
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    ON CONFLICT(user_id) DO UPDATE SET
                        headline = excluded.headline,
                        phone = excluded.phone,
                        location = excluded.location,
                        education_level = excluded.education_level,
                        university = excluded.university,
                        graduation_year = excluded.graduation_year,
                        target_role = excluded.target_role,
                        skills_summary = excluded.skills_summary,
                        bio = excluded.bio,
                        linkedin_url = excluded.linkedin_url,
                        portfolio_url = excluded.portfolio_url,
                        updated_at = datetime('now');
                    """,
                    (
                        user_id,
                        normalized["headline"],
                        normalized["phone"],
                        normalized["location"],
                        normalized["educationLevel"],
                        normalized["university"],
                        normalized["graduationYear"],
                        normalized["targetRole"],
                        normalized["skillsSummary"],
                        normalized["bio"],
                        normalized["linkedinUrl"],
                        normalized["portfolioUrl"],
                    ),
                )
                user_row = conn.execute(
                    """
                    SELECT id, email, full_name, created_at, updated_at, last_login_at
                    FROM users WHERE id = ?;
                    """,
                    (user_id,),
                ).fetchone()
            profile = fetch_user_profile(conn, user_id)
            stats = get_user_stats(conn, user_id)
            return (
                jsonify(
                    {
                        "user": {
                            "id": user_row["id"],
                            "email": user_row["email"],
                            "fullName": user_row["full_name"],
                            "createdAt": user_row["created_at"],
                            "updatedAt": user_row["updated_at"],
                            "lastLoginAt": user_row["last_login_at"],
                        },
                        "profile": profile,
                        "stats": stats,
                    }
                ),
                200,
                {"Cache-Control": "no-store"},
            )
        finally:
            conn.close()

    @app.get("/api/sessions")
    def list_sessions():
        user_id = g.current_user["id"]
        search_query = request.args.get("q", "").strip()
        conn = get_db_connection()
        try:
            if search_query:
                escaped = (
                    search_query.replace("\\", "\\\\")
                    .replace("%", "\\%")
                    .replace("_", "\\_")
                )
                pattern = f"%{escaped}%"
                rows = conn.execute(
                    """
                    SELECT s.id, s.title, s.category, s.created_at, s.updated_at,
                           COUNT(m.id) AS message_count
                    FROM chat_sessions s
                    LEFT JOIN chat_messages m ON m.session_id = s.id
                    WHERE s.user_id = ? AND s.title LIKE ? ESCAPE '\\'
                    GROUP BY s.id
                    ORDER BY datetime(s.updated_at) DESC, s.id DESC
                    LIMIT 50;
                    """,
                    (user_id, pattern),
                ).fetchall()
            else:
                rows = conn.execute(
                    """
                    SELECT s.id, s.title, s.category, s.created_at, s.updated_at,
                           COUNT(m.id) AS message_count
                    FROM chat_sessions s
                    LEFT JOIN chat_messages m ON m.session_id = s.id
                    WHERE s.user_id = ?
                    GROUP BY s.id
                    ORDER BY datetime(s.updated_at) DESC, s.id DESC
                    LIMIT 50;
                    """,
                    (user_id,),
                ).fetchall()
            return jsonify({"sessions": [dict(row) for row in rows]})
        finally:
            conn.close()

    @app.post("/api/sessions")
    def create_session():
        payload = request.get_json(silent=True)
        if payload is not None and not isinstance(payload, dict):
            return jsonify({"error": "Request body must be a JSON object."}), 400
        payload = payload or {}

        title = str(payload.get("title", "")).strip() or "New Career Chat"
        category = str(payload.get("category", "general")).strip() or "general"
        user_id = g.current_user["id"]

        conn = get_db_connection()
        try:
            with conn:
                cursor = conn.execute(
                    """
                    INSERT INTO chat_sessions (user_id, title, category)
                    VALUES (?, ?, ?);
                    """,
                    (user_id, title[:MAX_TITLE_LENGTH], category[:40]),
                )
                session_id = cursor.lastrowid
                row = conn.execute(
                    """
                    SELECT id, title, category, created_at, updated_at,
                           0 AS message_count
                    FROM chat_sessions
                    WHERE id = ? AND user_id = ?;
                    """,
                    (session_id, user_id),
                ).fetchone()
            return jsonify({"session": dict(row)}), 201
        finally:
            conn.close()

    @app.delete("/api/sessions/<int:session_id>")
    def delete_session(session_id: int):
        user_id = g.current_user["id"]
        conn = get_db_connection()
        try:
            existing = conn.execute(
                "SELECT id, user_id FROM chat_sessions WHERE id = ?;",
                (session_id,),
            ).fetchone()
            if existing is None:
                return jsonify({"error": "Conversation not found."}), 404
            if existing["user_id"] != user_id:
                return jsonify({"error": "Access denied for this conversation."}), 403

            with conn:
                conn.execute("DELETE FROM chat_sessions WHERE id = ? AND user_id = ?;", (session_id, user_id))

            return jsonify({"deleted": True, "session_id": session_id}), 200
        finally:
            conn.close()

    @app.get("/api/sessions/<int:session_id>/messages")
    def get_session_messages(session_id: int):
        user_id = g.current_user["id"]
        conn = get_db_connection()
        try:
            session_row = conn.execute(
                "SELECT id, user_id, title, category, created_at, updated_at FROM chat_sessions WHERE id = ?;",
                (session_id,),
            ).fetchone()
            if session_row is None:
                return jsonify({"error": "Conversation not found."}), 404
            if session_row["user_id"] != user_id:
                return jsonify({"error": "Access denied for this conversation."}), 403

            messages = conn.execute(
                """
                SELECT id, session_id, role, content,
                       attachment_name, attachment_mime, attachment_size, created_at
                FROM chat_messages
                WHERE session_id = ?
                ORDER BY id ASC;
                """,
                (session_id,),
            ).fetchall()
            return jsonify(
                {
                    "session": {
                        "id": session_row["id"],
                        "title": session_row["title"],
                        "category": session_row["category"],
                        "created_at": session_row["created_at"],
                        "updated_at": session_row["updated_at"],
                    },
                    "messages": [dict(msg) for msg in messages],
                }
            )
        finally:
            conn.close()

    @app.post("/api/sessions/<int:session_id>/messages")
    def post_session_message(session_id: int):
        payload = request.get_json(silent=True)
        if not isinstance(payload, dict):
            return jsonify({"error": "Request body must be a valid JSON object."}), 400

        content = str(payload.get("content", "")).strip()
        if not content:
            return jsonify({"error": "Message content cannot be empty."}), 400
        if len(content) > MAX_MESSAGE_LENGTH:
            return jsonify({"error": "Message exceeds maximum allowed length (10,000 characters)."}), 400

        attachment, attachment_error = validate_attachment_metadata(payload.get("attachment"))
        if attachment_error:
            return jsonify({"error": attachment_error}), 400

        user_id = g.current_user["id"]
        conn = get_db_connection()
        try:
            session_row = conn.execute(
                "SELECT id, user_id, title FROM chat_sessions WHERE id = ?;",
                (session_id,),
            ).fetchone()
            if session_row is None:
                return jsonify({"error": "Conversation not found."}), 404
            if session_row["user_id"] != user_id:
                return jsonify({"error": "Access denied for this conversation."}), 403

            existing_count_row = conn.execute(
                "SELECT COUNT(*) AS cnt FROM chat_messages WHERE session_id = ?;",
                (session_id,),
            ).fetchone()
            is_first_message = existing_count_row["cnt"] == 0

            history_limit = get_max_history_messages()
            recent_rows = conn.execute(
                """
                SELECT role, content, attachment_name, attachment_size
                FROM chat_messages
                WHERE session_id = ?
                ORDER BY id DESC
                LIMIT ?;
                """,
                (session_id, history_limit),
            ).fetchall()
            history_rows = [dict(row) for row in reversed(recent_rows)]

            try:
                reply_text = generate_career_reply(
                    history_rows=history_rows,
                    user_message=content,
                    attachment=attachment,
                )
            except AIServiceError as exc:
                return jsonify({"error": exc.message, "code": exc.code}), exc.status_code

            with conn:
                user_cursor = conn.execute(
                    """
                    INSERT INTO chat_messages (
                        session_id, user_id, role, content, attachment_name, attachment_mime, attachment_size
                    )
                    VALUES (?, ?, 'user', ?, ?, ?, ?);
                    """,
                    (
                        session_id,
                        user_id,
                        content,
                        attachment["name"] if attachment else None,
                        attachment["mime"] if attachment else None,
                        attachment["size"] if attachment else None,
                    ),
                )

                assistant_cursor = conn.execute(
                    """
                    INSERT INTO chat_messages (session_id, user_id, role, content)
                    VALUES (?, ?, 'assistant', ?);
                    """,
                    (session_id, user_id, reply_text),
                )

                updated_title = session_row["title"]
                if is_first_message and session_row["title"] in DEFAULT_TITLES:
                    updated_title = derive_session_title(content)

                conn.execute(
                    """
                    UPDATE chat_sessions
                    SET title = ?, updated_at = datetime('now')
                    WHERE id = ? AND user_id = ?;
                    """,
                    (updated_title[:MAX_TITLE_LENGTH], session_id, user_id),
                )

                updated_session = conn.execute(
                    "SELECT id, title, category, created_at, updated_at FROM chat_sessions WHERE id = ?;",
                    (session_id,),
                ).fetchone()

                created_rows = conn.execute(
                    """
                    SELECT id, session_id, role, content,
                           attachment_name, attachment_mime, attachment_size, created_at
                    FROM chat_messages
                    WHERE id IN (?, ?)
                    ORDER BY id ASC;
                    """,
                    (user_cursor.lastrowid, assistant_cursor.lastrowid),
                ).fetchall()

            return (
                jsonify(
                    {
                        "session": dict(updated_session),
                        "messages": [dict(row) for row in created_rows],
                    }
                ),
                201,
            )
        finally:
            conn.close()

    @app.delete("/api/sessions/<int:session_id>/messages")
    def clear_session_messages(session_id: int):
        user_id = g.current_user["id"]
        conn = get_db_connection()
        try:
            session_row = conn.execute(
                "SELECT id, user_id FROM chat_sessions WHERE id = ?;",
                (session_id,),
            ).fetchone()
            if session_row is None:
                return jsonify({"error": "Conversation not found."}), 404
            if session_row["user_id"] != user_id:
                return jsonify({"error": "Access denied for this conversation."}), 403

            with conn:
                conn.execute("DELETE FROM chat_messages WHERE session_id = ?;", (session_id,))
                conn.execute(
                    "UPDATE chat_sessions SET updated_at = datetime('now') WHERE id = ? AND user_id = ?;",
                    (session_id, user_id),
                )

            return jsonify({"cleared": True, "session_id": session_id}), 200
        finally:
            conn.close()

    def _serialize_resume_row(row) -> dict:
        data_obj = json.loads(row["data_json"]) if row["data_json"] else {}
        gen_obj = json.loads(row["generated_json"]) if row["generated_json"] else None
        return {
            "id": row["id"],
            "title": row["title"],
            "resumeType": row["resume_type"],
            "templateId": row["template_id"],
            "data": data_obj,
            "generated": gen_obj,
            "created_at": row["created_at"],
            "updated_at": row["updated_at"],
        }

    @app.get("/api/resumes")
    def list_resumes():
        user_id = g.current_user["id"]
        conn = get_db_connection()
        try:
            rows = conn.execute(
                """
                SELECT id, title, resume_type, template_id, full_name, email,
                       created_at, updated_at,
                       CASE WHEN generated_json IS NOT NULL THEN 1 ELSE 0 END AS has_generated
                FROM resumes
                WHERE user_id = ?
                ORDER BY datetime(updated_at) DESC, id DESC
                LIMIT 50;
                """,
                (user_id,),
            ).fetchall()
            return jsonify({"resumes": [dict(r) for r in rows]})
        finally:
            conn.close()

    @app.post("/api/resumes")
    def create_resume():
        payload = request.get_json(silent=True)
        if not isinstance(payload, dict):
            return jsonify({"error": "Request body must be a JSON object."}), 400

        normalized, err = validate_resume_payload(payload)
        if err or normalized is None:
            return jsonify({"error": err or "Invalid resume payload."}), 400

        generated = validate_generated_resume(payload.get("generated"))
        personal = normalized["personal"]
        user_id = g.current_user["id"]

        conn = get_db_connection()
        try:
            with conn:
                cur = conn.execute(
                    """
                    INSERT INTO resumes (
                        user_id, title, resume_type, template_id, full_name, email, phone, location, data_json, generated_json
                    )
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
                    """,
                    (
                        user_id,
                        normalized["title"],
                        normalized["resumeType"],
                        normalized["templateId"],
                        personal["fullName"],
                        personal["email"],
                        personal["phone"],
                        personal["location"],
                        json.dumps(normalized),
                        json.dumps(generated) if generated else None,
                    ),
                )
                row = conn.execute(
                    "SELECT * FROM resumes WHERE id = ? AND user_id = ?;",
                    (cur.lastrowid, user_id),
                ).fetchone()
            return jsonify({"resume": _serialize_resume_row(row)}), 201
        finally:
            conn.close()

    @app.get("/api/resumes/<int:resume_id>")
    def get_resume(resume_id: int):
        user_id = g.current_user["id"]
        conn = get_db_connection()
        try:
            row = conn.execute("SELECT * FROM resumes WHERE id = ?;", (resume_id,)).fetchone()
            if row is None:
                return jsonify({"error": "Resume not found."}), 404
            if row["user_id"] != user_id:
                return jsonify({"error": "Access denied for this resume."}), 403
            return jsonify({"resume": _serialize_resume_row(row)})
        finally:
            conn.close()

    @app.put("/api/resumes/<int:resume_id>")
    def update_resume(resume_id: int):
        payload = request.get_json(silent=True)
        if not isinstance(payload, dict):
            return jsonify({"error": "Request body must be a JSON object."}), 400

        normalized, err = validate_resume_payload(payload)
        if err or normalized is None:
            return jsonify({"error": err or "Invalid resume payload."}), 400

        generated = validate_generated_resume(payload.get("generated"))
        personal = normalized["personal"]
        user_id = g.current_user["id"]

        conn = get_db_connection()
        try:
            existing = conn.execute("SELECT id, user_id FROM resumes WHERE id = ?;", (resume_id,)).fetchone()
            if existing is None:
                return jsonify({"error": "Resume not found."}), 404
            if existing["user_id"] != user_id:
                return jsonify({"error": "Access denied for this resume."}), 403

            with conn:
                conn.execute(
                    """
                    UPDATE resumes
                    SET title = ?, resume_type = ?, template_id = ?, full_name = ?, email = ?,
                        phone = ?, location = ?, data_json = ?, generated_json = ?,
                        updated_at = datetime('now')
                    WHERE id = ? AND user_id = ?;
                    """,
                    (
                        normalized["title"],
                        normalized["resumeType"],
                        normalized["templateId"],
                        personal["fullName"],
                        personal["email"],
                        personal["phone"],
                        personal["location"],
                        json.dumps(normalized),
                        json.dumps(generated) if generated else None,
                        resume_id,
                        user_id,
                    ),
                )
                row = conn.execute("SELECT * FROM resumes WHERE id = ? AND user_id = ?;", (resume_id, user_id)).fetchone()
            return jsonify({"resume": _serialize_resume_row(row)}), 200
        finally:
            conn.close()

    @app.delete("/api/resumes/<int:resume_id>")
    def delete_resume(resume_id: int):
        user_id = g.current_user["id"]
        conn = get_db_connection()
        try:
            existing = conn.execute("SELECT id, user_id FROM resumes WHERE id = ?;", (resume_id,)).fetchone()
            if existing is None:
                return jsonify({"error": "Resume not found."}), 404
            if existing["user_id"] != user_id:
                return jsonify({"error": "Access denied for this resume."}), 403
            with conn:
                conn.execute("DELETE FROM resumes WHERE id = ? AND user_id = ?;", (resume_id, user_id))
            return jsonify({"deleted": True, "resume_id": resume_id}), 200
        finally:
            conn.close()

    @app.post("/api/resumes/generate")
    def generate_resume_ai():
        payload = request.get_json(silent=True)
        if not isinstance(payload, dict):
            return jsonify({"error": "Request body must be a JSON object."}), 400

        normalized, err = validate_resume_payload(payload)
        if err or normalized is None:
            return jsonify({"error": err or "Invalid resume input."}), 400

        section = str(payload.get("section", "all")).strip().lower() or "all"
        existing_generated = validate_generated_resume(payload.get("generated"))

        try:
            generated, model_name = generate_resume_content(
                resume_data=normalized,
                section=section,
                existing_generated=existing_generated,
            )
        except AIServiceError as exc:
            return jsonify({"error": exc.message, "code": exc.code}), exc.status_code

        return jsonify({"generated": generated, "model": model_name}), 200

    @app.post("/api/resumes/pdf")
    def export_resume_pdf_from_payload():
        payload = request.get_json(silent=True)
        if not isinstance(payload, dict):
            return jsonify({"error": "Request body must be a JSON object."}), 400

        normalized, err = validate_resume_payload(payload)
        if err or normalized is None:
            return jsonify({"error": err or "Invalid resume data for PDF generation."}), 400

        generated = validate_generated_resume(payload.get("generated"))
        pdf_bytes = build_resume_pdf(normalized, generated)
        safe_base = secure_filename(normalized["personal"]["fullName"]) or "JobNova_Resume"
        filename = f"{safe_base}_Resume.pdf"

        return Response(
            pdf_bytes,
            status=200,
            mimetype="application/pdf",
            headers={
                "Content-Disposition": f'attachment; filename="{filename}"',
                "Cache-Control": "no-store",
            },
        )

    @app.get("/api/resumes/<int:resume_id>/pdf")
    def export_saved_resume_pdf(resume_id: int):
        user_id = g.current_user["id"]
        conn = get_db_connection()
        try:
            row = conn.execute("SELECT * FROM resumes WHERE id = ?;", (resume_id,)).fetchone()
            if row is None:
                return jsonify({"error": "Resume not found."}), 404
            if row["user_id"] != user_id:
                return jsonify({"error": "Access denied for this resume."}), 403
            serialized = _serialize_resume_row(row)
        finally:
            conn.close()

        pdf_bytes = build_resume_pdf(serialized["data"], serialized["generated"])
        safe_base = secure_filename(serialized["data"].get("personal", {}).get("fullName", "")) or "JobNova_Resume"
        filename = f"{safe_base}_Resume.pdf"

        return Response(
            pdf_bytes,
            status=200,
            mimetype="application/pdf",
            headers={
                "Content-Disposition": f'attachment; filename="{filename}"',
                "Cache-Control": "no-store",
            },
        )

    def _extract_presented_token() -> str:
        header_tok = request.headers.get("X-Analyzer-Token", "").strip()
        if header_tok:
            return header_tok
        auth_hdr = request.headers.get("Authorization", "").strip()
        if auth_hdr.lower().startswith("bearer "):
            return auth_hdr[7:].strip()
        return ""

    def _serialize_analysis_row(row, include_report: bool = True) -> dict:
        report = json.loads(row["analysis_json"]) if row["analysis_json"] else {}
        item = {
            "id": row["id"],
            "originalFilename": row["original_filename"],
            "fileExt": row["file_ext"],
            "fileSizeBytes": row["file_size_bytes"],
            "wordCount": row["word_count"],
            "targetRole": row["target_role"],
            "readinessLevel": report.get("overview", {}).get("readinessLevel", "Developing"),
            "createdAt": row["created_at"],
        }
        if include_report:
            item["report"] = report
        return item

    @app.post("/api/analyzer/upload")
    def upload_and_analyze_resume():
        uploaded = request.files.get("file")
        target_role = str(request.form.get("targetRole", "")).strip()[:120]
        user_id = g.current_user["id"]

        try:
            safe_name, file_ext, raw_bytes = validate_uploaded_resume_file(uploaded)
            extracted_text = extract_resume_text(raw_bytes, file_ext)
        except ResumeUploadValidationError as exc:
            return jsonify({"error": exc.message}), exc.status_code

        redacted_text, contact_signals = inspect_and_redact_pii(extracted_text)
        upload_base = Path(app.config["UPLOAD_FOLDER"])
        stored_filename, _ = store_uploaded_resume_securely(upload_base, file_ext, raw_bytes)

        try:
            report, model_name = analyze_resume_with_ai(
                redacted_text=redacted_text,
                contact_signals=contact_signals,
                target_role=target_role,
            )
        except AIServiceError as exc:
            delete_stored_resume_file(upload_base, stored_filename)
            return jsonify({"error": exc.message, "code": exc.code}), exc.status_code
        except Exception:
            delete_stored_resume_file(upload_base, stored_filename)
            return jsonify({"error": "Resume analysis failed unexpectedly. Please try again."}), 500

        access_token, token_hash = generate_access_token()
        conn = get_db_connection()
        try:
            with conn:
                conn.execute(
                    """
                    INSERT INTO uploaded_resumes (user_id, original_filename, stored_filename, file_size_bytes)
                    VALUES (?, ?, ?, ?);
                    """,
                    (user_id, safe_name, stored_filename, len(raw_bytes)),
                )
                cur = conn.execute(
                    """
                    INSERT INTO resume_analyses (
                        user_id, original_filename, stored_filename, file_ext, file_size_bytes,
                        word_count, target_role, access_token_hash, analysis_json
                    )
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);
                    """,
                    (
                        user_id,
                        safe_name,
                        stored_filename,
                        file_ext,
                        len(raw_bytes),
                        int(contact_signals.get("wordCount", 0)),
                        target_role,
                        token_hash,
                        json.dumps(report),
                    ),
                )
                row = conn.execute(
                    "SELECT * FROM resume_analyses WHERE id = ? AND user_id = ?;",
                    (cur.lastrowid, user_id),
                ).fetchone()
            return (
                jsonify(
                    {
                        "analysis": _serialize_analysis_row(row, include_report=True),
                        "accessToken": access_token,
                        "model": model_name,
                    }
                ),
                201,
                {"Cache-Control": "no-store"},
            )
        finally:
            conn.close()

    @app.get("/api/analyzer/analyses")
    def list_scoped_analyses():
        user_id = g.current_user["id"]
        conn = get_db_connection()
        try:
            rows = conn.execute(
                "SELECT * FROM resume_analyses WHERE user_id = ? ORDER BY id DESC LIMIT 50;",
                (user_id,),
            ).fetchall()
            matched = [_serialize_analysis_row(row, include_report=False) for row in rows]
            return jsonify({"analyses": matched}), 200, {"Cache-Control": "no-store"}
        finally:
            conn.close()

    @app.get("/api/analyzer/analyses/<int:analysis_id>")
    def get_scoped_analysis(analysis_id: int):
        user_id = g.current_user["id"]
        conn = get_db_connection()
        try:
            row = conn.execute("SELECT * FROM resume_analyses WHERE id = ?;", (analysis_id,)).fetchone()
            if row is None:
                return jsonify({"error": "Resume analysis not found."}), 404
            if row["user_id"] != user_id:
                return jsonify({"error": "Access denied for this resume analysis."}), 403
            return jsonify({"analysis": _serialize_analysis_row(row, include_report=True)}), 200, {"Cache-Control": "no-store"}
        finally:
            conn.close()

    @app.delete("/api/analyzer/analyses/<int:analysis_id>")
    def delete_scoped_analysis(analysis_id: int):
        user_id = g.current_user["id"]
        conn = get_db_connection()
        try:
            row = conn.execute("SELECT * FROM resume_analyses WHERE id = ?;", (analysis_id,)).fetchone()
            if row is None:
                return jsonify({"error": "Resume analysis not found."}), 404
            if row["user_id"] != user_id:
                return jsonify({"error": "Access denied for this resume analysis."}), 403

            stored_filename = row["stored_filename"]
            with conn:
                conn.execute("DELETE FROM resume_analyses WHERE id = ? AND user_id = ?;", (analysis_id, user_id))
                conn.execute(
                    "DELETE FROM uploaded_resumes WHERE stored_filename = ? AND user_id = ?;",
                    (stored_filename, user_id),
                )

            delete_stored_resume_file(Path(app.config["UPLOAD_FOLDER"]), stored_filename)
            return jsonify({"deleted": True, "analysis_id": analysis_id}), 200
        finally:
            conn.close()

    def _serialize_cover_letter_row(row) -> dict:
        data_obj = json.loads(row["data_json"]) if row["data_json"] else {}
        highlights = json.loads(row["highlights_json"]) if row["highlights_json"] else []
        return {
            "id": row["id"],
            "title": row["title"],
            "applicantName": row["applicant_name"],
            "jobPosition": row["job_position"],
            "companyName": row["company_name"],
            "data": data_obj,
            "letterText": row["letter_text"],
            "requirementHighlights": highlights,
            "created_at": row["created_at"],
            "updated_at": row["updated_at"],
        }

    @app.get("/api/cover-letters")
    def list_cover_letters():
        user_id = g.current_user["id"]
        conn = get_db_connection()
        try:
            rows = conn.execute(
                """
                SELECT id, title, applicant_name, job_position, company_name, created_at, updated_at
                FROM cover_letters
                WHERE user_id = ?
                ORDER BY datetime(updated_at) DESC, id DESC
                LIMIT 50;
                """,
                (user_id,),
            ).fetchall()
            return jsonify({"coverLetters": [dict(r) for r in rows]})
        finally:
            conn.close()

    @app.post("/api/cover-letters")
    def create_cover_letter():
        payload = request.get_json(silent=True)
        if not isinstance(payload, dict):
            return jsonify({"error": "Request body must be a JSON object."}), 400
        normalized, err = validate_cover_letter_payload(payload)
        if err or normalized is None:
            return jsonify({"error": err or "Invalid cover letter payload."}), 400

        user_id = g.current_user["id"]
        conn = get_db_connection()
        try:
            with conn:
                cur = conn.execute(
                    """
                    INSERT INTO cover_letters (
                        user_id, title, applicant_name, job_position, company_name,
                        data_json, letter_text, highlights_json
                    )
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?);
                    """,
                    (
                        user_id,
                        normalized["title"],
                        normalized["applicantName"],
                        normalized["jobPosition"],
                        normalized["companyName"],
                        json.dumps(normalized),
                        normalized["letterText"],
                        json.dumps(normalized["requirementHighlights"]),
                    ),
                )
                row = conn.execute(
                    "SELECT * FROM cover_letters WHERE id = ? AND user_id = ?;",
                    (cur.lastrowid, user_id),
                ).fetchone()
            return jsonify({"coverLetter": _serialize_cover_letter_row(row)}), 201
        finally:
            conn.close()

    @app.get("/api/cover-letters/<int:letter_id>")
    def get_cover_letter(letter_id: int):
        user_id = g.current_user["id"]
        conn = get_db_connection()
        try:
            row = conn.execute("SELECT * FROM cover_letters WHERE id = ?;", (letter_id,)).fetchone()
            if row is None:
                return jsonify({"error": "Cover letter not found."}), 404
            if row["user_id"] != user_id:
                return jsonify({"error": "Access denied for this cover letter."}), 403
            return jsonify({"coverLetter": _serialize_cover_letter_row(row)})
        finally:
            conn.close()

    @app.put("/api/cover-letters/<int:letter_id>")
    def update_cover_letter(letter_id: int):
        payload = request.get_json(silent=True)
        if not isinstance(payload, dict):
            return jsonify({"error": "Request body must be a JSON object."}), 400
        normalized, err = validate_cover_letter_payload(payload)
        if err or normalized is None:
            return jsonify({"error": err or "Invalid cover letter payload."}), 400

        user_id = g.current_user["id"]
        conn = get_db_connection()
        try:
            existing = conn.execute("SELECT id, user_id FROM cover_letters WHERE id = ?;", (letter_id,)).fetchone()
            if existing is None:
                return jsonify({"error": "Cover letter not found."}), 404
            if existing["user_id"] != user_id:
                return jsonify({"error": "Access denied for this cover letter."}), 403
            with conn:
                conn.execute(
                    """
                    UPDATE cover_letters
                    SET title = ?, applicant_name = ?, job_position = ?, company_name = ?,
                        data_json = ?, letter_text = ?, highlights_json = ?, updated_at = datetime('now')
                    WHERE id = ? AND user_id = ?;
                    """,
                    (
                        normalized["title"],
                        normalized["applicantName"],
                        normalized["jobPosition"],
                        normalized["companyName"],
                        json.dumps(normalized),
                        normalized["letterText"],
                        json.dumps(normalized["requirementHighlights"]),
                        letter_id,
                        user_id,
                    ),
                )
                row = conn.execute(
                    "SELECT * FROM cover_letters WHERE id = ? AND user_id = ?;",
                    (letter_id, user_id),
                ).fetchone()
            return jsonify({"coverLetter": _serialize_cover_letter_row(row)}), 200
        finally:
            conn.close()

    @app.delete("/api/cover-letters/<int:letter_id>")
    def delete_cover_letter(letter_id: int):
        user_id = g.current_user["id"]
        conn = get_db_connection()
        try:
            existing = conn.execute("SELECT id, user_id FROM cover_letters WHERE id = ?;", (letter_id,)).fetchone()
            if existing is None:
                return jsonify({"error": "Cover letter not found."}), 404
            if existing["user_id"] != user_id:
                return jsonify({"error": "Access denied for this cover letter."}), 403
            with conn:
                conn.execute("DELETE FROM cover_letters WHERE id = ? AND user_id = ?;", (letter_id, user_id))
            return jsonify({"deleted": True, "letter_id": letter_id}), 200
        finally:
            conn.close()

    @app.post("/api/cover-letters/generate")
    def generate_cover_letter_ai():
        payload = request.get_json(silent=True)
        if not isinstance(payload, dict):
            return jsonify({"error": "Request body must be a JSON object."}), 400
        normalized, err = validate_cover_letter_payload(payload)
        if err or normalized is None:
            return jsonify({"error": err or "Invalid cover letter inputs."}), 400

        try:
            result, model_name = generate_cover_letter_content(normalized)
        except AIServiceError as exc:
            return jsonify({"error": exc.message, "code": exc.code}), exc.status_code

        return jsonify({"generated": result, "model": model_name}), 200

    @app.post("/api/cover-letters/pdf")
    def export_cover_letter_pdf():
        payload = request.get_json(silent=True)
        if not isinstance(payload, dict):
            return jsonify({"error": "Request body must be a JSON object."}), 400
        normalized, err = validate_cover_letter_payload(payload)
        if err or normalized is None:
            return jsonify({"error": err or "Invalid cover letter data for PDF export."}), 400

        letter_text = normalized.get("letterText", "").strip()
        if not letter_text:
            return jsonify({"error": "Please generate or enter cover letter content before downloading PDF."}), 400

        pdf_bytes = build_cover_letter_pdf(normalized, letter_text)
        safe_base = secure_filename(f"{normalized['applicantName']}_{normalized['companyName']}") or "JobNova_Cover_Letter"
        filename = f"{safe_base}_Cover_Letter.pdf"

        return Response(
            pdf_bytes,
            status=200,
            mimetype="application/pdf",
            headers={
                "Content-Disposition": f'attachment; filename="{filename}"',
                "Cache-Control": "no-store",
            },
        )

    @app.get("/api/cover-letters/<int:letter_id>/pdf")
    def export_saved_cover_letter_pdf(letter_id: int):
        user_id = g.current_user["id"]
        conn = get_db_connection()
        try:
            row = conn.execute("SELECT * FROM cover_letters WHERE id = ?;", (letter_id,)).fetchone()
            if row is None:
                return jsonify({"error": "Cover letter not found."}), 404
            if row["user_id"] != user_id:
                return jsonify({"error": "Access denied for this cover letter."}), 403
            serialized = _serialize_cover_letter_row(row)
        finally:
            conn.close()

        letter_text = (serialized.get("letterText") or "").strip()
        if not letter_text:
            return jsonify({"error": "Saved cover letter has no content to export."}), 400

        pdf_bytes = build_cover_letter_pdf(serialized["data"], letter_text)
        safe_base = secure_filename(f"{serialized['applicantName']}_{serialized['companyName']}") or "JobNova_Cover_Letter"
        filename = f"{safe_base}_Cover_Letter.pdf"

        return Response(
            pdf_bytes,
            status=200,
            mimetype="application/pdf",
            headers={
                "Content-Disposition": f'attachment; filename="{filename}"',
                "Cache-Control": "no-store",
            },
        )

    def _serialize_jd_analysis_row(row, include_report: bool = True) -> dict:
        analysis = json.loads(row["analysis_json"]) if row["analysis_json"] else {}
        item = {
            "id": row["id"],
            "jobTitle": row["job_title"],
            "companyInfo": row["company_info"],
            "resumeCompared": bool(row["resume_compared"]),
            "resumeFilename": row["resume_filename"],
            "jobDescriptionExcerpt": row["job_description_excerpt"],
            "createdAt": row["created_at"],
        }
        if include_report:
            item["analysis"] = analysis
        return item

    @app.post("/api/jd/analyze")
    def analyze_job_description():
        if request.content_type and "multipart/form-data" in request.content_type.lower():
            raw_jd = request.form.get("jobDescription", "")
            uploaded_resume = request.files.get("resume") or request.files.get("file")
        else:
            payload = request.get_json(silent=True)
            if not isinstance(payload, dict):
                return jsonify({"error": "Request body must be a JSON object or multipart form."}), 400
            raw_jd = payload.get("jobDescription", "")
            uploaded_resume = None

        jd_text, jd_err = validate_job_description_input(raw_jd)
        if jd_err or jd_text is None:
            return jsonify({"error": jd_err or "Invalid job description."}), 400

        redacted_resume: str | None = None
        resume_filename = ""
        if uploaded_resume is not None and uploaded_resume.filename:
            try:
                safe_name, file_ext, raw_bytes = validate_uploaded_resume_file(uploaded_resume)
                extracted_text = extract_resume_text(raw_bytes, file_ext)
            except ResumeUploadValidationError as exc:
                return jsonify({"error": exc.message}), exc.status_code
            redacted_resume, _ = inspect_and_redact_pii(extracted_text)
            resume_filename = safe_name

        try:
            analysis, model_name = analyze_job_description_with_ai(
                job_description=jd_text,
                redacted_resume_text=redacted_resume,
                resume_filename=resume_filename,
            )
        except AIServiceError as exc:
            return jsonify({"error": exc.message, "code": exc.code}), exc.status_code
        except Exception:
            return jsonify({"error": "Unable to analyze job description right now. Please try again."}), 500

        excerpt = " ".join(jd_text.split())[:220]
        user_id = g.current_user["id"]
        conn = get_db_connection()
        try:
            with conn:
                cur = conn.execute(
                    """
                    INSERT INTO jd_analyses (
                        user_id, job_title, company_info, resume_compared, resume_filename,
                        job_description_excerpt, analysis_json
                    )
                    VALUES (?, ?, ?, ?, ?, ?, ?);
                    """,
                    (
                        user_id,
                        analysis["jobTitle"],
                        analysis["companyInfo"][:260],
                        1 if redacted_resume else 0,
                        resume_filename,
                        excerpt,
                        json.dumps(analysis),
                    ),
                )
                row = conn.execute(
                    "SELECT * FROM jd_analyses WHERE id = ? AND user_id = ?;",
                    (cur.lastrowid, user_id),
                ).fetchone()
            return (
                jsonify(
                    {
                        "jdAnalysis": _serialize_jd_analysis_row(row, include_report=True),
                        "model": model_name,
                    }
                ),
                201,
                {"Cache-Control": "no-store"},
            )
        finally:
            conn.close()

    @app.get("/api/jd/analyses")
    def list_jd_analyses():
        user_id = g.current_user["id"]
        conn = get_db_connection()
        try:
            rows = conn.execute(
                """
                SELECT id, job_title, company_info, resume_compared, resume_filename,
                       job_description_excerpt, created_at
                FROM jd_analyses
                WHERE user_id = ?
                ORDER BY id DESC
                LIMIT 50;
                """,
                (user_id,),
            ).fetchall()
            items = [
                {
                    "id": r["id"],
                    "jobTitle": r["job_title"],
                    "companyInfo": r["company_info"],
                    "resumeCompared": bool(r["resume_compared"]),
                    "resumeFilename": r["resume_filename"],
                    "jobDescriptionExcerpt": r["job_description_excerpt"],
                    "createdAt": r["created_at"],
                }
                for r in rows
            ]
            return jsonify({"analyses": items}), 200
        finally:
            conn.close()

    @app.get("/api/jd/analyses/<int:analysis_id>")
    def get_jd_analysis(analysis_id: int):
        user_id = g.current_user["id"]
        conn = get_db_connection()
        try:
            row = conn.execute("SELECT * FROM jd_analyses WHERE id = ?;", (analysis_id,)).fetchone()
            if row is None:
                return jsonify({"error": "Job description analysis not found."}), 404
            if row["user_id"] != user_id:
                return jsonify({"error": "Access denied for this job description analysis."}), 403
            return jsonify({"jdAnalysis": _serialize_jd_analysis_row(row, include_report=True)}), 200
        finally:
            conn.close()

    @app.delete("/api/jd/analyses/<int:analysis_id>")
    def delete_jd_analysis(analysis_id: int):
        user_id = g.current_user["id"]
        conn = get_db_connection()
        try:
            existing = conn.execute("SELECT id, user_id FROM jd_analyses WHERE id = ?;", (analysis_id,)).fetchone()
            if existing is None:
                return jsonify({"error": "Job description analysis not found."}), 404
            if existing["user_id"] != user_id:
                return jsonify({"error": "Access denied for this job description analysis."}), 403
            with conn:
                conn.execute("DELETE FROM jd_analyses WHERE id = ? AND user_id = ?;", (analysis_id, user_id))
            return jsonify({"deleted": True, "analysis_id": analysis_id}), 200
        finally:
            conn.close()

    def _serialize_interview_session(row, attempts_rows=None) -> dict:
        questions = json.loads(row["questions_json"]) if row["questions_json"] else []
        prep_tips = json.loads(row["prep_tips_json"]) if row["prep_tips_json"] else []
        attempts = []
        if attempts_rows is not None:
            for a in attempts_rows:
                attempts.append(
                    {
                        "id": a["id"],
                        "questionIndex": a["question_index"],
                        "questionText": a["question_text"],
                        "userAnswer": a["user_answer"],
                        "feedback": json.loads(a["feedback_json"]) if a["feedback_json"] else {},
                        "createdAt": a["created_at"],
                    }
                )
        return {
            "id": row["id"],
            "title": row["title"],
            "category": row["category"],
            "categoryLabel": row["category_label"],
            "experienceLevel": row["experience_level"],
            "experienceLevelLabel": EXPERIENCE_LEVELS.get(row["experience_level"], row["experience_level"]),
            "targetRole": row["target_role"],
            "questions": questions,
            "prepTips": prep_tips,
            "disclaimer": row["disclaimer"] or HONEST_INTERVIEW_DISCLAIMER,
            "attempts": attempts,
            "createdAt": row["created_at"],
            "updatedAt": row["updated_at"],
        }

    @app.get("/api/interview/categories")
    def list_interview_categories():
        return jsonify(
            {
                "categories": [
                    {"key": k, **v} for k, v in INTERVIEW_CATEGORIES.items()
                ],
                "experienceLevels": [
                    {"key": k, "label": v} for k, v in EXPERIENCE_LEVELS.items()
                ],
                "disclaimer": HONEST_INTERVIEW_DISCLAIMER,
            }
        )

    @app.post("/api/interview/generate")
    def generate_interview_session():
        payload = request.get_json(silent=True)
        params, err = validate_generate_interview_payload(payload)
        if err or params is None:
            return jsonify({"error": err or "Invalid interview preparation request."}), 400

        try:
            pack, model_name = generate_interview_pack(params)
        except AIServiceError as exc:
            return jsonify({"error": exc.message, "code": exc.code}), exc.status_code
        except Exception:
            return jsonify({"error": "Unable to generate interview questions right now. Please try again."}), 500

        title = (
            f"{params['categoryLabel']} — {params['targetRole']}"
            if params["targetRole"]
            else f"{params['categoryLabel']} ({params['experienceLevelLabel']})"
        )

        user_id = g.current_user["id"]
        conn = get_db_connection()
        try:
            with conn:
                cur = conn.execute(
                    """
                    INSERT INTO interview_sessions (
                        user_id, title, category, category_label, experience_level, target_role,
                        questions_json, prep_tips_json, disclaimer
                    )
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);
                    """,
                    (
                        user_id,
                        title[:140],
                        pack["category"],
                        pack["categoryLabel"],
                        pack["experienceLevel"],
                        pack["targetRole"],
                        json.dumps(pack["questions"]),
                        json.dumps(pack["prepTips"]),
                        pack["disclaimer"],
                    ),
                )
                row = conn.execute(
                    "SELECT * FROM interview_sessions WHERE id = ? AND user_id = ?;",
                    (cur.lastrowid, user_id),
                ).fetchone()
            return jsonify({"session": _serialize_interview_session(row, []), "model": model_name}), 201
        finally:
            conn.close()

    @app.get("/api/interview/sessions")
    def list_interview_sessions():
        user_id = g.current_user["id"]
        conn = get_db_connection()
        try:
            rows = conn.execute(
                """
                SELECT s.id, s.title, s.category, s.category_label, s.experience_level,
                       s.target_role, s.created_at, s.updated_at, COUNT(a.id) AS attempt_count
                FROM interview_sessions s
                LEFT JOIN interview_attempts a ON a.session_id = s.id
                WHERE s.user_id = ?
                GROUP BY s.id
                ORDER BY s.id DESC
                LIMIT 50;
                """,
                (user_id,),
            ).fetchall()
            items = [
                {
                    "id": r["id"],
                    "title": r["title"],
                    "category": r["category"],
                    "categoryLabel": r["category_label"],
                    "experienceLevel": r["experience_level"],
                    "targetRole": r["target_role"],
                    "attemptCount": int(r["attempt_count"] or 0),
                    "createdAt": r["created_at"],
                    "updatedAt": r["updated_at"],
                }
                for r in rows
            ]
            return jsonify({"sessions": items}), 200
        finally:
            conn.close()

    @app.get("/api/interview/sessions/<int:session_id>")
    def get_interview_session(session_id: int):
        user_id = g.current_user["id"]
        conn = get_db_connection()
        try:
            row = conn.execute("SELECT * FROM interview_sessions WHERE id = ?;", (session_id,)).fetchone()
            if row is None:
                return jsonify({"error": "Interview session not found."}), 404
            if row["user_id"] != user_id:
                return jsonify({"error": "Access denied for this interview session."}), 403
            attempts = conn.execute(
                "SELECT * FROM interview_attempts WHERE session_id = ? ORDER BY id ASC;",
                (session_id,),
            ).fetchall()
            return jsonify({"session": _serialize_interview_session(row, attempts)}), 200
        finally:
            conn.close()

    @app.delete("/api/interview/sessions/<int:session_id>")
    def delete_interview_session(session_id: int):
        user_id = g.current_user["id"]
        conn = get_db_connection()
        try:
            existing = conn.execute("SELECT id, user_id FROM interview_sessions WHERE id = ?;", (session_id,)).fetchone()
            if existing is None:
                return jsonify({"error": "Interview session not found."}), 404
            if existing["user_id"] != user_id:
                return jsonify({"error": "Access denied for this interview session."}), 403
            with conn:
                conn.execute("DELETE FROM interview_sessions WHERE id = ? AND user_id = ?;", (session_id, user_id))
            return jsonify({"deleted": True, "session_id": session_id}), 200
        finally:
            conn.close()

    @app.post("/api/interview/sessions/<int:session_id>/answer")
    def submit_mock_interview_answer(session_id: int):
        payload = request.get_json(silent=True)
        if not isinstance(payload, dict):
            return jsonify({"error": "Request body must be a JSON object."}), 400

        try:
            q_index = int(payload.get("questionIndex", 0))
        except (TypeError, ValueError):
            return jsonify({"error": "Valid questionIndex is required."}), 400

        user_answer = str(payload.get("answer", "")).strip()
        if not user_answer:
            return jsonify({"error": "Please enter your answer before submitting."}), 400

        user_id = g.current_user["id"]
        conn = get_db_connection()
        try:
            row = conn.execute("SELECT * FROM interview_sessions WHERE id = ?;", (session_id,)).fetchone()
            if row is None:
                return jsonify({"error": "Interview session not found."}), 404
            if row["user_id"] != user_id:
                return jsonify({"error": "Access denied for this interview session."}), 403
            questions = json.loads(row["questions_json"]) if row["questions_json"] else []
            if q_index < 0 or q_index >= len(questions):
                return jsonify({"error": "Selected question index is out of range."}), 400
            target_q = questions[q_index]
            question_text = str(target_q.get("question", "")).strip()
            cat_label = row["category_label"]
            exp_label = EXPERIENCE_LEVELS.get(row["experience_level"], row["experience_level"])
            target_role = row["target_role"]
        finally:
            conn.close()

        try:
            feedback, model_name = evaluate_mock_answer(
                category_label=cat_label,
                experience_level_label=exp_label,
                target_role=target_role,
                question_text=question_text,
                user_answer=user_answer,
            )
        except ValueError as exc:
            return jsonify({"error": str(exc)}), 400
        except AIServiceError as exc:
            return jsonify({"error": exc.message, "code": exc.code}), exc.status_code
        except Exception:
            return jsonify({"error": "Unable to evaluate your answer right now. Please try again."}), 500

        conn = get_db_connection()
        try:
            with conn:
                cur = conn.execute(
                    """
                    INSERT INTO interview_attempts (
                        session_id, question_index, question_text, user_answer, feedback_json
                    )
                    VALUES (?, ?, ?, ?, ?);
                    """,
                    (
                        session_id,
                        q_index,
                        question_text,
                        user_answer[:6000],
                        json.dumps(feedback),
                    ),
                )
                conn.execute(
                    "UPDATE interview_sessions SET updated_at = datetime('now') WHERE id = ? AND user_id = ?;",
                    (session_id, user_id),
                )
                att_row = conn.execute(
                    "SELECT * FROM interview_attempts WHERE id = ?;",
                    (cur.lastrowid,),
                ).fetchone()
            return (
                jsonify(
                    {
                        "attempt": {
                            "id": att_row["id"],
                            "questionIndex": att_row["question_index"],
                            "questionText": att_row["question_text"],
                            "userAnswer": att_row["user_answer"],
                            "feedback": feedback,
                            "createdAt": att_row["created_at"],
                        },
                        "model": model_name,
                    }
                ),
                201,
            )
        finally:
            conn.close()

    @app.errorhandler(400)
    def handle_bad_request(error):
        if request.path.startswith("/api/"):
            return jsonify({"error": "Bad request."}), 400
        return "Bad request.", 400

    @app.errorhandler(404)
    def handle_not_found(error):
        if request.path.startswith("/api/"):
            return jsonify({"error": "API endpoint not found."}), 404
        return send_from_directory(app.static_folder, "index.html")

    @app.errorhandler(405)
    def handle_method_not_allowed(error):
        if request.path.startswith("/api/"):
            return jsonify({"error": "Method not allowed."}), 405
        return "Method not allowed.", 405

    @app.errorhandler(413)
    def handle_payload_too_large(error):
        if request.path.startswith("/api/"):
            return jsonify({"error": "Request payload exceeds the 5 MB limit."}), 413
        return "Payload too large.", 413

    @app.errorhandler(500)
    def handle_server_error(error):
        if request.path.startswith("/api/"):
            return jsonify({"error": "Internal server error."}), 500
        return "Internal server error.", 500

    return app


app = create_app()

if __name__ == "__main__":
    host = os.getenv("HOST", "0.0.0.0")
    port = int(os.getenv("PORT", "5000"))
    debug = os.getenv("FLASK_DEBUG", "false").lower() in {"1", "true", "yes"}
    app.run(host=host, port=port, debug=debug)
