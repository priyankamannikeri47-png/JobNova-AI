"""Authentication, password hashing, session management, and user profile validation (Stage 10)."""

from __future__ import annotations

import hashlib
import hmac
import os
import re
import secrets
import sqlite3
from typing import Any
from urllib.parse import urlparse

EMAIL_RE = re.compile(r"^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$")
PHONE_RE = re.compile(r"^[0-9+()\-\s]{5,40}$")

SCRYPT_N = 16384
SCRYPT_R = 8
SCRYPT_P = 1
SCRYPT_DKLEN = 64
SESSION_TTL_HOURS = 24


def hash_password(password: str) -> str:
    """Hash a plaintext password using scrypt with a 128-bit cryptographic salt."""
    salt = os.urandom(16)
    digest = hashlib.scrypt(
        password.encode("utf-8"),
        salt=salt,
        n=SCRYPT_N,
        r=SCRYPT_R,
        p=SCRYPT_P,
        dklen=SCRYPT_DKLEN,
    )
    return f"scrypt${SCRYPT_N}${SCRYPT_R}${SCRYPT_P}${salt.hex()}${digest.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    """Verify a plaintext password against a stored scrypt digest in constant time."""
    if not isinstance(password, str) or not isinstance(stored_hash, str):
        return False
    parts = stored_hash.split("$")
    if len(parts) != 6 or parts[0] != "scrypt":
        return False
    try:
        n = int(parts[1])
        r = int(parts[2])
        p = int(parts[3])
        salt = bytes.fromhex(parts[4])
        expected = bytes.fromhex(parts[5])
    except (ValueError, TypeError):
        return False

    if n < 1024 or r < 1 or p < 1 or len(salt) < 8 or len(expected) < 16:
        return False

    try:
        derived = hashlib.scrypt(
            password.encode("utf-8"),
            salt=salt,
            n=n,
            r=r,
            p=p,
            dklen=len(expected),
        )
    except (ValueError, MemoryError):
        return False
    return hmac.compare_digest(derived, expected)


def normalize_and_validate_email(raw_email: Any) -> tuple[str, str | None]:
    """Normalize and validate an email address."""
    email = str(raw_email or "").strip().lower()
    if not email:
        return "", "Email address is required."
    if len(email) > 160 or not EMAIL_RE.match(email):
        return "", "Please enter a valid email address."
    return email, None


def validate_password_policy(password: Any) -> str | None:
    """Validate password strength rules for registration and password updates."""
    if not isinstance(password, str) or not password:
        return "Password is required."
    if "\x00" in password:
        return "Password contains unsupported characters."
    if len(password) < 8:
        return "Password must be at least 8 characters long."
    if len(password) > 128:
        return "Password must not exceed 128 characters."
    if not any(ch.isalpha() for ch in password) or not any(ch.isdigit() for ch in password):
        return "Password must include at least one letter and one number."
    return None


def validate_registration_payload(payload: Any) -> tuple[dict[str, str] | None, str | None]:
    """Validate new user registration inputs."""
    if not isinstance(payload, dict):
        return None, "Request body must be a JSON object."

    full_name = " ".join(str(payload.get("fullName", "")).split())[:120]
    if len(full_name) < 2:
        return None, "Full name must be at least 2 characters long."

    email, email_err = normalize_and_validate_email(payload.get("email"))
    if email_err:
        return None, email_err

    password = payload.get("password")
    pwd_err = validate_password_policy(password)
    if pwd_err:
        return None, pwd_err

    target_role = " ".join(str(payload.get("targetRole", "")).split())[:120]
    return {
        "fullName": full_name,
        "email": email,
        "password": str(password),
        "targetRole": target_role,
    }, None


def validate_login_payload(payload: Any) -> tuple[dict[str, str] | None, str | None]:
    """Validate login inputs."""
    if not isinstance(payload, dict):
        return None, "Request body must be a JSON object."

    email, email_err = normalize_and_validate_email(payload.get("email"))
    if email_err:
        return None, email_err

    password = payload.get("password")
    if not isinstance(password, str) or not password or len(password) > 128:
        return None, "Password is required."

    return {"email": email, "password": password}, None


def _validate_http_url(raw_url: Any, field_label: str) -> tuple[str, str | None]:
    cleaned = str(raw_url or "").strip()[:300]
    if not cleaned:
        return "", None
    parsed = urlparse(cleaned)
    if parsed.scheme.lower() not in {"http", "https"} or not parsed.netloc:
        return "", f"{field_label} must start with http:// or https://."
    return cleaned, None


def validate_profile_payload(payload: Any) -> tuple[dict[str, str] | None, str | None]:
    """Validate user profile updates."""
    if not isinstance(payload, dict):
        return None, "Request body must be a JSON object."

    full_name = " ".join(str(payload.get("fullName", "")).split())[:120]
    if len(full_name) < 2:
        return None, "Full name must be at least 2 characters long."

    phone = str(payload.get("phone", "")).strip()[:40]
    if phone and not PHONE_RE.match(phone):
        return None, "Phone number contains invalid characters."

    linkedin_url, linkedin_err = _validate_http_url(payload.get("linkedinUrl"), "LinkedIn URL")
    if linkedin_err:
        return None, linkedin_err

    portfolio_url, portfolio_err = _validate_http_url(payload.get("portfolioUrl"), "Portfolio URL")
    if portfolio_err:
        return None, portfolio_err

    return {
        "fullName": full_name,
        "headline": str(payload.get("headline", "")).strip()[:160],
        "phone": phone,
        "location": str(payload.get("location", "")).strip()[:120],
        "educationLevel": str(payload.get("educationLevel", "")).strip()[:120],
        "university": str(payload.get("university", "")).strip()[:160],
        "graduationYear": str(payload.get("graduationYear", "")).strip()[:20],
        "targetRole": str(payload.get("targetRole", "")).strip()[:120],
        "skillsSummary": str(payload.get("skillsSummary", "")).strip()[:1000],
        "bio": str(payload.get("bio", "")).strip()[:1500],
        "linkedinUrl": linkedin_url,
        "portfolioUrl": portfolio_url,
    }, None


def hash_session_token(raw_token: str) -> str:
    """Derive SHA-256 hex digest for server-side session token lookup."""
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def generate_session_token() -> tuple[str, str]:
    """Generate a high-entropy bearer session token and its SHA-256 hash."""
    raw_token = secrets.token_urlsafe(32)
    return raw_token, hash_session_token(raw_token)


def create_user_session(
    conn: sqlite3.Connection,
    user_id: int,
    user_agent: str = "",
    ttl_hours: int = SESSION_TTL_HOURS,
) -> dict[str, Any]:
    """Create a persistent server-side session record and return token details."""
    raw_token, token_hash = generate_session_token()
    safe_agent = " ".join(str(user_agent or "").split())[:200]
    safe_hours = max(1, min(168, int(ttl_hours)))

    cur = conn.execute(
        """
        INSERT INTO user_sessions (user_id, token_hash, user_agent, expires_at)
        VALUES (?, ?, ?, datetime('now', ?));
        """,
        (user_id, token_hash, safe_agent, f"+{safe_hours} hours"),
    )
    row = conn.execute(
        "SELECT id, created_at, expires_at FROM user_sessions WHERE id = ?;",
        (cur.lastrowid,),
    ).fetchone()
    return {
        "token": raw_token,
        "sessionId": row["id"],
        "createdAt": row["created_at"],
        "expiresAt": row["expires_at"],
    }


def extract_bearer_token(auth_header: str) -> str:
    """Extract bearer token from Authorization header."""
    header = str(auth_header or "").strip()
    if len(header) > 7 and header[:7].lower() == "bearer ":
        return header[7:].strip()
    return ""


def authenticate_session(
    conn: sqlite3.Connection,
    auth_header: str,
) -> tuple[dict[str, Any] | None, dict[str, Any] | None]:
    """Verify Authorization bearer token against active, non-expired SQLite sessions."""
    raw_token = extract_bearer_token(auth_header)
    if not raw_token or len(raw_token) < 20 or len(raw_token) > 256:
        return None, None

    token_hash = hash_session_token(raw_token)
    row = conn.execute(
        """
        SELECT s.id AS session_id, s.user_id, s.user_agent, s.created_at AS session_created_at,
               s.last_seen_at, s.expires_at,
               u.email, u.full_name, u.is_active, u.created_at AS user_created_at,
               u.updated_at AS user_updated_at, u.last_login_at
        FROM user_sessions s
        JOIN users u ON u.id = s.user_id
        WHERE s.token_hash = ?
          AND s.revoked_at IS NULL
          AND datetime(s.expires_at) > datetime('now')
          AND u.is_active = 1;
        """,
        (token_hash,),
    ).fetchone()
    if row is None:
        return None, None

    with conn:
        conn.execute(
            "UPDATE user_sessions SET last_seen_at = datetime('now') WHERE id = ?;",
            (row["session_id"],),
        )

    user = {
        "id": row["user_id"],
        "email": row["email"],
        "fullName": row["full_name"],
        "createdAt": row["user_created_at"],
        "updatedAt": row["user_updated_at"],
        "lastLoginAt": row["last_login_at"],
    }
    session = {
        "id": row["session_id"],
        "userAgent": row["user_agent"],
        "createdAt": row["session_created_at"],
        "lastSeenAt": row["last_seen_at"],
        "expiresAt": row["expires_at"],
    }
    return user, session


def get_user_stats(conn: sqlite3.Connection, user_id: int) -> dict[str, int]:
    """Retrieve per-user summary counts across stored career data."""
    def _count(query: str) -> int:
        row = conn.execute(query, (user_id,)).fetchone()
        return int(row["cnt"] if row else 0)

    return {
        "conversations": _count("SELECT COUNT(*) AS cnt FROM chat_sessions WHERE user_id = ?;"),
        "messages": _count(
            """
            SELECT COUNT(*) AS cnt
            FROM chat_messages m
            JOIN chat_sessions s ON s.id = m.session_id
            WHERE s.user_id = ?;
            """
        ),
        "resumes": _count("SELECT COUNT(*) AS cnt FROM resumes WHERE user_id = ?;"),
        "coverLetters": _count("SELECT COUNT(*) AS cnt FROM cover_letters WHERE user_id = ?;"),
        "resumeAnalyses": _count("SELECT COUNT(*) AS cnt FROM resume_analyses WHERE user_id = ?;"),
        "jdAnalyses": _count("SELECT COUNT(*) AS cnt FROM jd_analyses WHERE user_id = ?;"),
        "interviewSessions": _count("SELECT COUNT(*) AS cnt FROM interview_sessions WHERE user_id = ?;"),
    }


def fetch_user_profile(conn: sqlite3.Connection, user_id: int) -> dict[str, Any]:
    """Fetch a user's profile row (creating a blank profile if missing)."""
    row = conn.execute(
        "SELECT * FROM user_profiles WHERE user_id = ?;",
        (user_id,),
    ).fetchone()
    if row is None:
        with conn:
            conn.execute("INSERT INTO user_profiles (user_id) VALUES (?);", (user_id,))
        row = conn.execute(
            "SELECT * FROM user_profiles WHERE user_id = ?;",
            (user_id,),
        ).fetchone()

    return {
        "headline": row["headline"],
        "phone": row["phone"],
        "location": row["location"],
        "educationLevel": row["education_level"],
        "university": row["university"],
        "graduationYear": row["graduation_year"],
        "targetRole": row["target_role"],
        "skillsSummary": row["skills_summary"],
        "bio": row["bio"],
        "linkedinUrl": row["linkedin_url"],
        "portfolioUrl": row["portfolio_url"],
        "updatedAt": row["updated_at"],
    }
