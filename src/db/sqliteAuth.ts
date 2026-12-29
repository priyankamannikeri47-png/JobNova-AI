import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..', '..');
const DEFAULT_DB_PATH = path.join(ROOT_DIR, 'JobNova', 'database', 'jobnova.db');

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_DKLEN = 64;
const SESSION_TTL_HOURS = 24;

const EMAIL_RE = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
const PHONE_RE = /^[0-9+()\-\s]{5,40}$/;

export type UserRole = 'user' | 'admin';
export type SessionScope = 'user' | 'admin';

export interface AuthUser {
  id: number;
  email: string;
  fullName: string;
  role?: UserRole;
  createdAt: string;
  updatedAt: string;
  lastLoginAt: string | null;
}

export interface AuthProfile {
  headline: string;
  phone: string;
  location: string;
  educationLevel: string;
  university: string;
  graduationYear: string;
  targetRole: string;
  skillsSummary: string;
  bio: string;
  linkedinUrl: string;
  portfolioUrl: string;
  updatedAt: string;
}

export interface AuthSessionMeta {
  id: number;
  userAgent: string;
  scope?: SessionScope;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: string;
}

export interface UserStats {
  conversations: number;
  messages: number;
  resumes: number;
  coverLetters: number;
  resumeAnalyses: number;
  jdAnalyses: number;
  interviewSessions: number;
}

let dbInstance: DatabaseSync | null = null;

export function resolveSqliteDbPath(): string {
  const configured = (process.env.DATABASE_PATH || '').trim();
  if (!configured) return DEFAULT_DB_PATH;
  return path.isAbsolute(configured)
    ? configured
    : path.resolve(ROOT_DIR, 'JobNova', configured);
}

function ensureColumn(db: DatabaseSync, table: string, column: string, definition: string): void {
  const cols = db.prepare(`PRAGMA table_info(${table});`).all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition};`);
  }
}

export function getSqliteDb(): DatabaseSync {
  if (dbInstance) return dbInstance;
  const dbPath = resolveSqliteDbPath();
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA busy_timeout = 5000;');
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA synchronous = NORMAL;');
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      last_login_at TEXT
    );

    CREATE TABLE IF NOT EXISTS user_profiles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE,
      headline TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      location TEXT NOT NULL DEFAULT '',
      education_level TEXT NOT NULL DEFAULT '',
      university TEXT NOT NULL DEFAULT '',
      graduation_year TEXT NOT NULL DEFAULT '',
      target_role TEXT NOT NULL DEFAULT '',
      skills_summary TEXT NOT NULL DEFAULT '',
      bio TEXT NOT NULL DEFAULT '',
      linkedin_url TEXT NOT NULL DEFAULT '',
      portfolio_url TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS user_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      token_hash TEXT NOT NULL UNIQUE,
      user_agent TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      last_seen_at TEXT NOT NULL DEFAULT (datetime('now')),
      expires_at TEXT NOT NULL,
      revoked_at TEXT,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS chat_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      title TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'general',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS chat_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id INTEGER NOT NULL,
      user_id INTEGER,
      role TEXT NOT NULL CHECK (role IN ('user', 'assistant', 'system')),
      content TEXT NOT NULL,
      attachment_name TEXT,
      attachment_mime TEXT,
      attachment_size INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (session_id) REFERENCES chat_sessions(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS uploaded_resumes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      original_filename TEXT NOT NULL,
      stored_filename TEXT NOT NULL,
      file_size_bytes INTEGER NOT NULL DEFAULT 0,
      uploaded_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS resumes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      title TEXT NOT NULL,
      resume_type TEXT NOT NULL DEFAULT 'fresher',
      template_id TEXT NOT NULL DEFAULT 'modern-professional',
      full_name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT NOT NULL DEFAULT '',
      location TEXT NOT NULL DEFAULT '',
      data_json TEXT NOT NULL,
      generated_json TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS resume_analyses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      original_filename TEXT NOT NULL,
      stored_filename TEXT NOT NULL,
      file_ext TEXT NOT NULL,
      file_size_bytes INTEGER NOT NULL DEFAULT 0,
      word_count INTEGER NOT NULL DEFAULT 0,
      target_role TEXT NOT NULL DEFAULT '',
      access_token_hash TEXT NOT NULL,
      analysis_json TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS cover_letters (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      title TEXT NOT NULL,
      applicant_name TEXT NOT NULL,
      job_position TEXT NOT NULL,
      company_name TEXT NOT NULL,
      data_json TEXT NOT NULL,
      letter_text TEXT NOT NULL DEFAULT '',
      highlights_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS jd_analyses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      job_title TEXT NOT NULL,
      company_info TEXT NOT NULL DEFAULT '',
      resume_compared INTEGER NOT NULL DEFAULT 0,
      resume_filename TEXT NOT NULL DEFAULT '',
      job_description_excerpt TEXT NOT NULL DEFAULT '',
      analysis_json TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS interview_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      category_label TEXT NOT NULL,
      experience_level TEXT NOT NULL DEFAULT 'fresher',
      target_role TEXT NOT NULL DEFAULT '',
      questions_json TEXT NOT NULL,
      prep_tips_json TEXT NOT NULL DEFAULT '[]',
      disclaimer TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS interview_attempts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id INTEGER NOT NULL,
      question_index INTEGER NOT NULL,
      question_text TEXT NOT NULL,
      user_answer TEXT NOT NULL,
      feedback_json TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (session_id) REFERENCES interview_sessions(id) ON DELETE CASCADE
    );
  `);

  for (const tbl of [
    'chat_sessions',
    'chat_messages',
    'uploaded_resumes',
    'resumes',
    'resume_analyses',
    'cover_letters',
    'jd_analyses',
    'interview_sessions',
  ]) {
    ensureColumn(db, tbl, 'user_id', 'INTEGER');
    db.exec(`CREATE INDEX IF NOT EXISTS idx_${tbl}_user_id ON ${tbl}(user_id);`);
  }

  ensureColumn(db, 'chat_sessions', 'resume_text', 'TEXT');
  ensureColumn(db, 'chat_sessions', 'resume_filename', 'TEXT');
  ensureColumn(db, 'chat_messages', 'attachments_json', 'TEXT');

  ensureColumn(db, 'users', 'role', "TEXT NOT NULL DEFAULT 'user'");
  ensureColumn(db, 'user_sessions', 'session_scope', "TEXT NOT NULL DEFAULT 'user'");

  db.exec(`
    CREATE TABLE IF NOT EXISTS admin_activity_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      admin_user_id INTEGER,
      action TEXT NOT NULL,
      target_type TEXT NOT NULL DEFAULT '',
      target_id TEXT NOT NULL DEFAULT '',
      details_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (admin_user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS ai_usage_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      feature TEXT NOT NULL,
      model TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL CHECK (status IN ('success', 'error')),
      http_status INTEGER NOT NULL DEFAULT 200,
      error_code TEXT NOT NULL DEFAULT '',
      latency_ms INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS user_feedback (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      category TEXT NOT NULL CHECK (category IN ('suggestion', 'bug', 'feature', 'general')) DEFAULT 'general',
      rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5) DEFAULT 5,
      subject TEXT NOT NULL,
      message TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('open', 'reviewed', 'resolved')) DEFAULT 'open',
      admin_note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_by INTEGER,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL
    );
  `);

  db.exec('CREATE INDEX IF NOT EXISTS idx_user_sessions_user_id ON user_sessions(user_id);');
  db.exec('CREATE INDEX IF NOT EXISTS idx_user_sessions_token_hash ON user_sessions(token_hash);');
  db.exec('CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);');
  db.exec('CREATE INDEX IF NOT EXISTS idx_ai_usage_created_at ON ai_usage_logs(created_at);');
  db.exec('CREATE INDEX IF NOT EXISTS idx_ai_usage_feature ON ai_usage_logs(feature);');
  db.exec('CREATE INDEX IF NOT EXISTS idx_user_feedback_status ON user_feedback(status);');
  db.exec('CREATE INDEX IF NOT EXISTS idx_admin_logs_created_at ON admin_activity_logs(created_at);');

  const seedSetting = db.prepare(
    'INSERT OR IGNORE INTO app_settings (key, value) VALUES (?, ?);',
  );
  for (const [k, v] of Object.entries(DEFAULT_APP_SETTINGS)) {
    seedSetting.run(k, v);
  }

  dbInstance = db;
  return db;
}

export function checkSqliteHealth(): boolean {
  try {
    const db = getSqliteDb();
    const row = db.prepare('SELECT 1 AS ok;').get() as { ok?: number } | undefined;
    return row?.ok === 1;
  } catch {
    return false;
  }
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16);
  const digest = crypto.scryptSync(password, salt, SCRYPT_DKLEN, {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
  });
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt.toString('hex')}$${digest.toString('hex')}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  if (typeof password !== 'string' || typeof storedHash !== 'string') return false;
  const parts = storedHash.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;

  const n = Number(parts[1]);
  const r = Number(parts[2]);
  const p = Number(parts[3]);
  if (!Number.isInteger(n) || n < 1024 || !Number.isInteger(r) || r < 1 || !Number.isInteger(p) || p < 1) {
    return false;
  }

  let salt: Buffer;
  let expected: Buffer;
  try {
    salt = Buffer.from(parts[4], 'hex');
    expected = Buffer.from(parts[5], 'hex');
  } catch {
    return false;
  }
  if (salt.length < 8 || expected.length < 16) return false;

  try {
    const derived = crypto.scryptSync(password, salt, expected.length, { N: n, r, p });
    return derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function normalizeAndValidateEmail(raw: unknown): { email: string; error: string | null } {
  const email = String(raw || '').trim().toLowerCase();
  if (!email) return { email: '', error: 'Email address is required.' };
  if (email.length > 160 || !EMAIL_RE.test(email)) {
    return { email: '', error: 'Please enter a valid email address.' };
  }
  return { email, error: null };
}

export function validatePasswordPolicy(password: unknown): string | null {
  if (typeof password !== 'string' || !password) return 'Password is required.';
  if (password.includes('\0')) return 'Password contains unsupported characters.';
  if (password.length < 8) return 'Password must be at least 8 characters long.';
  if (password.length > 128) return 'Password must not exceed 128 characters.';
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    return 'Password must include at least one letter and one number.';
  }
  return null;
}

export function validateHttpUrl(raw: unknown, label: string): { url: string; error: string | null } {
  const cleaned = String(raw || '').trim().slice(0, 300);
  if (!cleaned) return { url: '', error: null };
  try {
    const u = new URL(cleaned);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') {
      return { url: '', error: `${label} must start with http:// or https://.` };
    }
    return { url: cleaned, error: null };
  } catch {
    return { url: '', error: `${label} must be a valid http:// or https:// URL.` };
  }
}

export function validatePhoneOptional(raw: unknown): { phone: string; error: string | null } {
  const phone = String(raw || '').trim().slice(0, 40);
  if (phone && !PHONE_RE.test(phone)) {
    return { phone: '', error: 'Phone number contains invalid characters.' };
  }
  return { phone, error: null };
}

export function hashSessionToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken, 'utf8').digest('hex');
}

export function createUserSession(
  db: DatabaseSync,
  userId: number,
  userAgent = '',
  ttlHours = SESSION_TTL_HOURS,
  scope: SessionScope = 'user',
): { token: string; sessionId: number; createdAt: string; expiresAt: string } {
  const token = crypto.randomBytes(32).toString('base64url');
  const tokenHash = hashSessionToken(token);
  const safeAgent = String(userAgent || '').replace(/\s+/g, ' ').trim().slice(0, 200);
  const safeHours = Math.max(1, Math.min(168, Math.trunc(ttlHours)));
  const safeScope: SessionScope = scope === 'admin' ? 'admin' : 'user';

  const info = db
    .prepare(
      `INSERT INTO user_sessions (user_id, token_hash, user_agent, session_scope, expires_at)
       VALUES (?, ?, ?, ?, datetime('now', ?));`,
    )
    .run(userId, tokenHash, safeAgent, safeScope, `+${safeHours} hours`);

  const row = db
    .prepare('SELECT id, created_at, expires_at FROM user_sessions WHERE id = ?;')
    .get(Number(info.lastInsertRowid)) as { id: number; created_at: string; expires_at: string };

  return {
    token,
    sessionId: Number(row.id),
    createdAt: row.created_at,
    expiresAt: row.expires_at,
  };
}

export function authenticateBearerHeader(
  db: DatabaseSync,
  authHeader: string | undefined,
): { user: AuthUser; session: AuthSessionMeta } | null {
  const hdr = String(authHeader || '').trim();
  if (!hdr.toLowerCase().startsWith('bearer ')) return null;
  const rawToken = hdr.slice(7).trim();
  if (!rawToken || rawToken.length < 20 || rawToken.length > 256) return null;

  const tokenHash = hashSessionToken(rawToken);
  const row = db
    .prepare(
      `SELECT s.id AS session_id, s.user_id, s.user_agent, s.session_scope,
              s.created_at AS session_created_at, s.last_seen_at, s.expires_at,
              u.email, u.full_name, u.role, u.is_active, u.created_at AS user_created_at,
              u.updated_at AS user_updated_at, u.last_login_at
       FROM user_sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ?
         AND s.revoked_at IS NULL
         AND datetime(s.expires_at) > datetime('now')
         AND u.is_active = 1;`,
    )
    .get(tokenHash) as Record<string, unknown> | undefined;

  if (!row) return null;

  const sessionId = Number(row.session_id);
  db.prepare("UPDATE user_sessions SET last_seen_at = datetime('now') WHERE id = ?;").run(sessionId);

  const role: UserRole = row.role === 'admin' ? 'admin' : 'user';
  const scope: SessionScope = row.session_scope === 'admin' ? 'admin' : 'user';

  return {
    user: {
      id: Number(row.user_id),
      email: String(row.email),
      fullName: String(row.full_name),
      role,
      createdAt: String(row.user_created_at),
      updatedAt: String(row.user_updated_at),
      lastLoginAt: row.last_login_at ? String(row.last_login_at) : null,
    },
    session: {
      id: sessionId,
      userAgent: String(row.user_agent || ''),
      scope,
      createdAt: String(row.session_created_at),
      lastSeenAt: String(row.last_seen_at),
      expiresAt: String(row.expires_at),
    },
  };
}

export function fetchUserProfile(db: DatabaseSync, userId: number): AuthProfile {
  let row = db
    .prepare('SELECT * FROM user_profiles WHERE user_id = ?;')
    .get(userId) as Record<string, unknown> | undefined;

  if (!row) {
    db.prepare('INSERT INTO user_profiles (user_id) VALUES (?);').run(userId);
    row = db
      .prepare('SELECT * FROM user_profiles WHERE user_id = ?;')
      .get(userId) as Record<string, unknown>;
  }

  return {
    headline: String(row.headline || ''),
    phone: String(row.phone || ''),
    location: String(row.location || ''),
    educationLevel: String(row.education_level || ''),
    university: String(row.university || ''),
    graduationYear: String(row.graduation_year || ''),
    targetRole: String(row.target_role || ''),
    skillsSummary: String(row.skills_summary || ''),
    bio: String(row.bio || ''),
    linkedinUrl: String(row.linkedin_url || ''),
    portfolioUrl: String(row.portfolio_url || ''),
    updatedAt: String(row.updated_at || ''),
  };
}

export function getUserStats(db: DatabaseSync, userId: number): UserStats {
  const count = (sql: string) => {
    const r = db.prepare(sql).get(userId) as { cnt?: number } | undefined;
    return Number(r?.cnt || 0);
  };
  return {
    conversations: count('SELECT COUNT(*) AS cnt FROM chat_sessions WHERE user_id = ?;'),
    messages: count(
      'SELECT COUNT(*) AS cnt FROM chat_messages m JOIN chat_sessions s ON s.id = m.session_id WHERE s.user_id = ?;',
    ),
    resumes: count('SELECT COUNT(*) AS cnt FROM resumes WHERE user_id = ?;'),
    coverLetters: count('SELECT COUNT(*) AS cnt FROM cover_letters WHERE user_id = ?;'),
    resumeAnalyses: count('SELECT COUNT(*) AS cnt FROM resume_analyses WHERE user_id = ?;'),
    jdAnalyses: count('SELECT COUNT(*) AS cnt FROM jd_analyses WHERE user_id = ?;'),
    interviewSessions: count('SELECT COUNT(*) AS cnt FROM interview_sessions WHERE user_id = ?;'),
  };
}

export const DEFAULT_APP_SETTINGS: Record<string, string> = {
  allow_registrations: 'true',
  maintenance_banner: '',
  support_email: '',
  max_upload_mb: '5',
  ai_retry_enabled: 'true',
};

export function getAppSettings(db: DatabaseSync): Record<string, string> {
  const out: Record<string, string> = { ...DEFAULT_APP_SETTINGS };
  try {
    const rows = db.prepare('SELECT key, value FROM app_settings;').all() as Array<{
      key: string;
      value: string;
    }>;
    for (const r of rows) {
      if (Object.prototype.hasOwnProperty.call(DEFAULT_APP_SETTINGS, r.key)) {
        out[r.key] = String(r.value ?? '');
      }
    }
  } catch {
    // Fallback to defaults if table unavailable
  }
  return out;
}

export function logAiUsage(
  db: DatabaseSync,
  entry: {
    userId: number | null;
    feature: string;
    model: string;
    status: 'success' | 'error';
    httpStatus: number;
    errorCode?: string;
    latencyMs: number;
  },
): void {
  try {
    db.prepare(
      `INSERT INTO ai_usage_logs (user_id, feature, model, status, http_status, error_code, latency_ms)
       VALUES (?, ?, ?, ?, ?, ?, ?);`,
    ).run(
      entry.userId,
      String(entry.feature || 'unknown').slice(0, 60),
      String(entry.model || '').slice(0, 120),
      entry.status === 'success' ? 'success' : 'error',
      Math.max(0, Math.min(599, Math.trunc(entry.httpStatus || 0))),
      String(entry.errorCode || '').slice(0, 80),
      Math.max(0, Math.min(300000, Math.trunc(entry.latencyMs || 0))),
    );
  } catch {
    // Telemetry logging must never interrupt user requests
  }
}

export function logAdminActivity(
  db: DatabaseSync,
  adminUserId: number | null,
  action: string,
  targetType = '',
  targetId = '',
  details: Record<string, unknown> = {},
): void {
  try {
    db.prepare(
      `INSERT INTO admin_activity_logs (admin_user_id, action, target_type, target_id, details_json)
       VALUES (?, ?, ?, ?, ?);`,
    ).run(
      adminUserId,
      String(action || 'unknown').slice(0, 80),
      String(targetType || '').slice(0, 60),
      String(targetId || '').slice(0, 80),
      JSON.stringify(details).slice(0, 1000),
    );
  } catch {
    // Never break admin response on audit log write failure
  }
}
