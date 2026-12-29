import crypto from 'crypto';
import type express from 'express';
import fs from 'fs';
import type { DatabaseSync } from 'node:sqlite';
import {
  type AuthSessionMeta,
  type AuthUser,
  type UserRole,
  DEFAULT_APP_SETTINGS,
  authenticateBearerHeader,
  checkSqliteHealth,
  createUserSession,
  getAppSettings,
  hashPassword,
  logAdminActivity,
  normalizeAndValidateEmail,
  resolveSqliteDbPath,
  validatePasswordPolicy,
  verifyPassword,
} from '../db/sqliteAuth.ts';

export interface AdminAuthedRequest extends express.Request {
  authUser?: AuthUser;
  authSession?: AuthSessionMeta;
}

interface AdminRouteDeps {
  resolveApiKey: () => string;
  resolveModel: () => string;
  getAiRetryEnabled: () => boolean;
}

const ADMIN_SESSION_TTL_HOURS = 8;
const ALLOWED_FEEDBACK_CATEGORIES = new Set(['suggestion', 'bug', 'feature', 'general']);
const ALLOWED_FEEDBACK_STATUSES = new Set(['open', 'reviewed', 'resolved']);
const ALLOWED_AI_FEATURES = new Set([
  'chat',
  'resume_builder',
  'resume_analyzer',
  'cover_letter',
  'jd_analyzer',
  'interview_prep',
]);

function timingSafeStringEqual(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a, 'utf8').digest();
  const hashB = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function getEnvAdminCredentials(): { email: string; password: string } | null {
  const rawEmail = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const rawPassword = process.env.ADMIN_PASSWORD || '';
  if (!rawPassword) return null;
  const email = rawEmail || 'admin@jobnova.local';
  const { email: normalized, error } = normalizeAndValidateEmail(email);
  if (error) return null;
  return { email: normalized, password: rawPassword };
}

function countActiveAdmins(db: DatabaseSync): number {
  const row = db
    .prepare("SELECT COUNT(*) AS cnt FROM users WHERE role = 'admin' AND is_active = 1;")
    .get() as { cnt?: number } | undefined;
  return Number(row?.cnt || 0);
}

function countAllAdmins(db: DatabaseSync): number {
  const row = db
    .prepare("SELECT COUNT(*) AS cnt FROM users WHERE role = 'admin';")
    .get() as { cnt?: number } | undefined;
  return Number(row?.cnt || 0);
}

function parsePositiveInt(raw: unknown, fallback: number, min: number, max: number): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.trunc(n)));
}

function fillDateSeries(
  days: number,
  rows: Array<{ bucket: string; cnt: number }>,
): Array<{ date: string; count: number }> {
  const map = new Map<string, number>();
  for (const r of rows) {
    map.set(String(r.bucket), Number(r.cnt || 0));
  }
  const series: Array<{ date: string; count: number }> = [];
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  for (let i = days - 1; i >= 0; i -= 1) {
    const d = new Date(today.getTime() - i * 86400000);
    const key = d.toISOString().slice(0, 10);
    series.push({ date: key, count: map.get(key) || 0 });
  }
  return series;
}

export function registerAdminAndFeedbackRoutes(
  app: express.Express,
  db: DatabaseSync,
  deps: AdminRouteDeps,
): void {
  // Public safe app config (no secrets)
  app.get('/api/public-config', (_req, res) => {
    const settings = getAppSettings(db);
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      allowRegistrations: settings.allow_registrations !== 'false',
      maintenanceBanner: settings.maintenance_banner || '',
      supportEmail: settings.support_email || '',
      maxUploadMb: parsePositiveInt(settings.max_upload_mb, 5, 1, 5),
    });
  });

  // Authenticated user feedback submission
  app.post('/api/feedback', (req: AdminAuthedRequest, res) => {
    const user = req.authUser;
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const body = req.body;
    if (!body || typeof body !== 'object') {
      res.status(400).json({ error: 'Request body must be a JSON object.' });
      return;
    }
    const category = String(body.category || 'general').trim().toLowerCase();
    if (!ALLOWED_FEEDBACK_CATEGORIES.has(category)) {
      res.status(400).json({ error: 'Invalid feedback category.' });
      return;
    }
    const ratingNum = Number(body.rating);
    if (!Number.isInteger(ratingNum) || ratingNum < 1 || ratingNum > 5) {
      res.status(400).json({ error: 'Rating must be an integer between 1 and 5.' });
      return;
    }
    const subject = String(body.subject || '').replace(/\s+/g, ' ').trim().slice(0, 140);
    if (subject.length < 3) {
      res.status(400).json({ error: 'Subject must be at least 3 characters long.' });
      return;
    }
    const message = String(body.message || '').trim().slice(0, 2000);
    if (message.length < 8) {
      res.status(400).json({ error: 'Message must be at least 8 characters long.' });
      return;
    }

    const info = db
      .prepare(
        `INSERT INTO user_feedback (user_id, category, rating, subject, message, status)
         VALUES (?, ?, ?, ?, ?, 'open');`,
      )
      .run(user.id, category, ratingNum, subject, message);

    res.status(201).json({
      feedback: {
        id: Number(info.lastInsertRowid),
        category,
        rating: ratingNum,
        subject,
        status: 'open',
      },
      message: 'Thank you for your feedback! Our team has received it.',
    });
  });

  // --- Admin Authentication (separate scope, NO public registration) ---
  app.get('/api/admin/auth/status', (_req, res) => {
    const envAdmin = getEnvAdminCredentials();
    const adminCount = countAllAdmins(db);
    const setupRequired = !envAdmin && adminCount === 0;
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      setupRequired,
      envAdminConfigured: Boolean(envAdmin),
    });
  });

  // One-time atomic first-run admin setup (permanently locked once an admin exists or ADMIN_PASSWORD is set)
  app.post('/api/admin/auth/setup', (req, res) => {
    const envAdmin = getEnvAdminCredentials();
    if (envAdmin) {
      res.setHeader('Cache-Control', 'no-store');
      res.status(403).json({ error: 'Admin setup is managed by server environment configuration.' });
      return;
    }

    const body = req.body;
    if (!body || typeof body !== 'object') {
      res.status(400).json({ error: 'Request body must be a JSON object.' });
      return;
    }
    const fullName = String(body.fullName || '').replace(/\s+/g, ' ').trim().slice(0, 120);
    if (fullName.length < 2) {
      res.status(400).json({ error: 'Full name must be at least 2 characters long.' });
      return;
    }
    const { email, error: emailErr } = normalizeAndValidateEmail(body.email);
    if (emailErr) {
      res.status(400).json({ error: emailErr });
      return;
    }
    const pwdErr = validatePasswordPolicy(body.password);
    if (pwdErr) {
      res.status(400).json({ error: pwdErr });
      return;
    }

    const pwdHash = hashPassword(String(body.password));
    const userAgent = String(req.header('User-Agent') || '');

    let adminId = 0;
    try {
      db.exec('BEGIN IMMEDIATE;');
      const existingAdmins = countAllAdmins(db);
      if (existingAdmins > 0) {
        db.exec('ROLLBACK;');
        res.setHeader('Cache-Control', 'no-store');
        res.status(403).json({ error: 'Initial administrator setup has already been completed.' });
        return;
      }

      const existingEmail = db.prepare('SELECT id FROM users WHERE email = ?;').get(email) as
        | { id?: number }
        | undefined;
      if (existingEmail) {
        db.exec('ROLLBACK;');
        res.status(409).json({
          error: 'An account with this email already exists. Choose a dedicated administrator email.',
        });
        return;
      }

      const info = db
        .prepare(
          `INSERT INTO users (email, full_name, password_hash, role, is_active, last_login_at)
           VALUES (?, ?, ?, 'admin', 1, datetime('now'));`,
        )
        .run(email, fullName, pwdHash);
      adminId = Number(info.lastInsertRowid);
      db.prepare('INSERT INTO user_profiles (user_id, headline) VALUES (?, ?);').run(
        adminId,
        'JobNova Administrator',
      );
      db.exec('COMMIT;');
    } catch {
      try {
        db.exec('ROLLBACK;');
      } catch {
        // Ignore rollback failure
      }
      res.status(500).json({ error: 'Unable to complete administrator setup.' });
      return;
    }

    const sessionInfo = createUserSession(db, adminId, userAgent, ADMIN_SESSION_TTL_HOURS, 'admin');
    logAdminActivity(db, adminId, 'admin.bootstrap_setup', 'user', String(adminId), { email });

    const userRow = db
      .prepare('SELECT id, email, full_name, role, created_at, updated_at, last_login_at FROM users WHERE id = ?;')
      .get(adminId) as Record<string, unknown>;

    res.setHeader('Cache-Control', 'no-store');
    res.status(201).json({
      token: sessionInfo.token,
      expiresAt: sessionInfo.expiresAt,
      sessionId: sessionInfo.sessionId,
      admin: {
        id: Number(userRow.id),
        email: String(userRow.email),
        fullName: String(userRow.full_name),
        role: 'admin' as UserRole,
        createdAt: String(userRow.created_at),
        updatedAt: String(userRow.updated_at),
        lastLoginAt: userRow.last_login_at ? String(userRow.last_login_at) : null,
      },
    });
  });

  app.post('/api/admin/auth/login', (req, res) => {
    const body = req.body;
    if (!body || typeof body !== 'object') {
      res.status(400).json({ error: 'Request body must be a JSON object.' });
      return;
    }
    const { email, error: emailErr } = normalizeAndValidateEmail(body.email);
    if (emailErr) {
      res.status(400).json({ error: emailErr });
      return;
    }
    const password = body.password;
    if (typeof password !== 'string' || !password || password.length > 128) {
      res.status(400).json({ error: 'Password is required.' });
      return;
    }

    const userAgent = String(req.header('User-Agent') || '');
    const envAdmin = getEnvAdminCredentials();

    // Check env-configured admin credentials first using constant-time comparison
    if (
      envAdmin &&
      timingSafeStringEqual(email, envAdmin.email) &&
      timingSafeStringEqual(password, envAdmin.password)
    ) {
      let row = db
        .prepare('SELECT id, email, full_name, role, is_active FROM users WHERE email = ?;')
        .get(envAdmin.email) as Record<string, unknown> | undefined;

      let adminId: number;
      if (!row) {
        const pwdHash = hashPassword(envAdmin.password);
        const info = db
          .prepare(
            `INSERT INTO users (email, full_name, password_hash, role, is_active, last_login_at)
             VALUES (?, 'JobNova Admin', ?, 'admin', 1, datetime('now'));`,
          )
          .run(envAdmin.email, pwdHash);
        adminId = Number(info.lastInsertRowid);
        db.prepare('INSERT INTO user_profiles (user_id, headline) VALUES (?, ?);').run(
          adminId,
          'JobNova Administrator',
        );
      } else {
        adminId = Number(row.id);
        db.prepare(
          "UPDATE users SET role = 'admin', is_active = 1, last_login_at = datetime('now'), updated_at = datetime('now') WHERE id = ?;",
        ).run(adminId);
      }

      const sessionInfo = createUserSession(db, adminId, userAgent, ADMIN_SESSION_TTL_HOURS, 'admin');
      logAdminActivity(db, adminId, 'admin.login', 'session', String(sessionInfo.sessionId), {
        method: 'env_credentials',
      });

      const refreshed = db
        .prepare('SELECT id, email, full_name, role, created_at, updated_at, last_login_at FROM users WHERE id = ?;')
        .get(adminId) as Record<string, unknown>;

      res.setHeader('Cache-Control', 'no-store');
      res.json({
        token: sessionInfo.token,
        expiresAt: sessionInfo.expiresAt,
        sessionId: sessionInfo.sessionId,
        admin: {
          id: Number(refreshed.id),
          email: String(refreshed.email),
          fullName: String(refreshed.full_name),
          role: 'admin' as UserRole,
          createdAt: String(refreshed.created_at),
          updatedAt: String(refreshed.updated_at),
          lastLoginAt: refreshed.last_login_at ? String(refreshed.last_login_at) : null,
        },
      });
      return;
    }

    // Standard DB-backed admin login
    const row = db
      .prepare(
        `SELECT id, email, full_name, password_hash, role, is_active, created_at, updated_at, last_login_at
         FROM users WHERE email = ?;`,
      )
      .get(email) as Record<string, unknown> | undefined;

    if (!row || !row.is_active || !verifyPassword(password, String(row.password_hash))) {
      res.setHeader('Cache-Control', 'no-store');
      res.status(401).json({ error: 'Invalid administrator credentials.' });
      return;
    }

    if (row.role !== 'admin') {
      res.setHeader('Cache-Control', 'no-store');
      res.status(403).json({ error: 'This account does not have administrator access.' });
      return;
    }

    const adminId = Number(row.id);
    db.prepare("UPDATE users SET last_login_at = datetime('now'), updated_at = datetime('now') WHERE id = ?;").run(
      adminId,
    );
    const sessionInfo = createUserSession(db, adminId, userAgent, ADMIN_SESSION_TTL_HOURS, 'admin');
    logAdminActivity(db, adminId, 'admin.login', 'session', String(sessionInfo.sessionId), {
      method: 'password',
    });

    const refreshed = db
      .prepare('SELECT id, email, full_name, role, created_at, updated_at, last_login_at FROM users WHERE id = ?;')
      .get(adminId) as Record<string, unknown>;

    res.setHeader('Cache-Control', 'no-store');
    res.json({
      token: sessionInfo.token,
      expiresAt: sessionInfo.expiresAt,
      sessionId: sessionInfo.sessionId,
      admin: {
        id: Number(refreshed.id),
        email: String(refreshed.email),
        fullName: String(refreshed.full_name),
        role: 'admin' as UserRole,
        createdAt: String(refreshed.created_at),
        updatedAt: String(refreshed.updated_at),
        lastLoginAt: refreshed.last_login_at ? String(refreshed.last_login_at) : null,
      },
    });
  });

  // Strict RBAC guard for ALL remaining /api/admin/* endpoints
  const requireAdmin: express.RequestHandler = (req: AdminAuthedRequest, res, next) => {
    const auth = authenticateBearerHeader(db, req.header('Authorization'));
    if (!auth) {
      res.setHeader('Cache-Control', 'no-store');
      res.status(401).json({
        error: 'Administrator authentication required.',
        code: 'admin_auth_required',
      });
      return;
    }
    if (auth.user.role !== 'admin' || auth.session.scope !== 'admin') {
      res.setHeader('Cache-Control', 'no-store');
      res.status(403).json({
        error: 'Forbidden. Administrator privileges and an admin session are required.',
        code: 'admin_forbidden',
      });
      return;
    }
    req.authUser = auth.user;
    req.authSession = auth.session;
    next();
  };

  const adminRouter = requireAdmin;

  app.post('/api/admin/auth/logout', adminRouter, (req: AdminAuthedRequest, res) => {
    const adminId = req.authUser!.id;
    const sessionId = req.authSession!.id;
    db.prepare(
      "UPDATE user_sessions SET revoked_at = datetime('now') WHERE id = ? AND user_id = ? AND revoked_at IS NULL;",
    ).run(sessionId, adminId);
    logAdminActivity(db, adminId, 'admin.logout', 'session', String(sessionId));
    res.setHeader('Cache-Control', 'no-store');
    res.json({ loggedOut: true });
  });

  app.get('/api/admin/auth/me', adminRouter, (req: AdminAuthedRequest, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      admin: req.authUser,
      session: req.authSession,
    });
  });

  // --- Admin Dashboard KPIs & Trends ---
  app.get('/api/admin/dashboard', adminRouter, (_req, res) => {
    const scalar = (sql: string): number => {
      const r = db.prepare(sql).get() as { cnt?: number } | undefined;
      return Number(r?.cnt || 0);
    };

    const kpis = {
      totalUsers: scalar('SELECT COUNT(*) AS cnt FROM users;'),
      activeUsers: scalar('SELECT COUNT(*) AS cnt FROM users WHERE is_active = 1;'),
      activeLast7Days: scalar(
        "SELECT COUNT(*) AS cnt FROM users WHERE is_active = 1 AND last_login_at IS NOT NULL AND datetime(last_login_at) >= datetime('now', '-7 days');",
      ),
      totalAdmins: scalar("SELECT COUNT(*) AS cnt FROM users WHERE role = 'admin' AND is_active = 1;"),
      totalConversations: scalar('SELECT COUNT(*) AS cnt FROM chat_sessions;'),
      totalMessages: scalar('SELECT COUNT(*) AS cnt FROM chat_messages;'),
      resumeBuilderCount: scalar('SELECT COUNT(*) AS cnt FROM resumes;'),
      resumeAnalyzerCount: scalar('SELECT COUNT(*) AS cnt FROM resume_analyses;'),
      coverLetterCount: scalar('SELECT COUNT(*) AS cnt FROM cover_letters;'),
      interviewPrepCount: scalar('SELECT COUNT(*) AS cnt FROM interview_sessions;'),
      jdAnalysisCount: scalar('SELECT COUNT(*) AS cnt FROM jd_analyses;'),
      openFeedbackCount: scalar("SELECT COUNT(*) AS cnt FROM user_feedback WHERE status = 'open';"),
      aiRequests7d: scalar(
        "SELECT COUNT(*) AS cnt FROM ai_usage_logs WHERE datetime(created_at) >= datetime('now', '-7 days');",
      ),
      aiErrors7d: scalar(
        "SELECT COUNT(*) AS cnt FROM ai_usage_logs WHERE status = 'error' AND datetime(created_at) >= datetime('now', '-7 days');",
      ),
    };

    const regRows = db
      .prepare(
        `SELECT substr(created_at, 1, 10) AS bucket, COUNT(*) AS cnt
         FROM users
         WHERE datetime(created_at) >= datetime('now', '-14 days')
         GROUP BY bucket
         ORDER BY bucket ASC;`,
      )
      .all() as Array<{ bucket: string; cnt: number }>;

    const chatRows = db
      .prepare(
        `SELECT substr(created_at, 1, 10) AS bucket, COUNT(*) AS cnt
         FROM chat_sessions
         WHERE datetime(created_at) >= datetime('now', '-14 days')
         GROUP BY bucket
         ORDER BY bucket ASC;`,
      )
      .all() as Array<{ bucket: string; cnt: number }>;

    const featureUsage = [
      { key: 'chat', label: 'AI Chatbot', count: kpis.totalConversations },
      { key: 'resume_builder', label: 'Resume Builder', count: kpis.resumeBuilderCount },
      { key: 'resume_analyzer', label: 'Resume Analyzer', count: kpis.resumeAnalyzerCount },
      { key: 'cover_letter', label: 'Cover Letters', count: kpis.coverLetterCount },
      { key: 'interview_prep', label: 'Interview Prep', count: kpis.interviewPrepCount },
      { key: 'jd_analyzer', label: 'JD Analyzer', count: kpis.jdAnalysisCount },
    ];

    const recentUsers = db
      .prepare(
        `SELECT id, email, full_name, role, is_active, created_at, last_login_at
         FROM users
         ORDER BY id DESC
         LIMIT 5;`,
      )
      .all() as Array<Record<string, unknown>>;

    res.json({
      kpis,
      featureUsage,
      registrationTrend: fillDateSeries(14, regRows),
      conversationTrend: fillDateSeries(14, chatRows),
      recentUsers: recentUsers.map((u) => ({
        id: Number(u.id),
        email: String(u.email),
        fullName: String(u.full_name),
        role: u.role === 'admin' ? 'admin' : 'user',
        isActive: Boolean(u.is_active),
        createdAt: String(u.created_at),
        lastLoginAt: u.last_login_at ? String(u.last_login_at) : null,
      })),
    });
  });

  // --- User Management (strictly NO password hashes returned) ---
  app.get('/api/admin/users', adminRouter, (req, res) => {
    const q = String(req.query.q || '').trim().slice(0, 120);
    const roleFilter = String(req.query.role || 'all').trim().toLowerCase();
    const statusFilter = String(req.query.status || 'all').trim().toLowerCase();
    const page = parsePositiveInt(req.query.page, 1, 1, 10000);
    const pageSize = parsePositiveInt(req.query.pageSize, 20, 5, 100);
    const offset = (page - 1) * pageSize;

    const where: string[] = [];
    const params: Array<string | number> = [];

    if (q) {
      const like = `%${q.toLowerCase()}%`;
      where.push('(LOWER(u.email) LIKE ? OR LOWER(u.full_name) LIKE ?)');
      params.push(like, like);
    }
    if (roleFilter === 'user' || roleFilter === 'admin') {
      where.push('u.role = ?');
      params.push(roleFilter);
    }
    if (statusFilter === 'active') {
      where.push('u.is_active = 1');
    } else if (statusFilter === 'inactive') {
      where.push('u.is_active = 0');
    }

    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const totalRow = db
      .prepare(`SELECT COUNT(*) AS cnt FROM users u ${whereSql};`)
      .get(...params) as { cnt?: number } | undefined;
    const total = Number(totalRow?.cnt || 0);

    const rows = db
      .prepare(
        `SELECT u.id, u.email, u.full_name, u.role, u.is_active, u.created_at, u.updated_at, u.last_login_at,
                (SELECT COUNT(*) FROM chat_sessions cs WHERE cs.user_id = u.id) AS conversations_count,
                (SELECT COUNT(*) FROM resumes r WHERE r.user_id = u.id) AS resumes_count,
                (SELECT COUNT(*) FROM cover_letters cl WHERE cl.user_id = u.id) AS cover_letters_count,
                (SELECT COUNT(*) FROM resume_analyses ra WHERE ra.user_id = u.id) AS analyses_count,
                (SELECT COUNT(*) FROM jd_analyses jd WHERE jd.user_id = u.id) AS jd_count,
                (SELECT COUNT(*) FROM interview_sessions iv WHERE iv.user_id = u.id) AS interview_count,
                (SELECT COUNT(*) FROM user_sessions s WHERE s.user_id = u.id AND s.revoked_at IS NULL AND datetime(s.expires_at) > datetime('now')) AS active_sessions_count
         FROM users u
         ${whereSql}
         ORDER BY u.id DESC
         LIMIT ? OFFSET ?;`,
      )
      .all(...params, pageSize, offset) as Array<Record<string, unknown>>;

    res.json({
      users: rows.map((u) => ({
        id: Number(u.id),
        email: String(u.email),
        fullName: String(u.full_name),
        role: u.role === 'admin' ? 'admin' : 'user',
        isActive: Boolean(u.is_active),
        createdAt: String(u.created_at),
        updatedAt: String(u.updated_at),
        lastLoginAt: u.last_login_at ? String(u.last_login_at) : null,
        activeSessions: Number(u.active_sessions_count || 0),
        activityTotal:
          Number(u.conversations_count || 0) +
          Number(u.resumes_count || 0) +
          Number(u.cover_letters_count || 0) +
          Number(u.analyses_count || 0) +
          Number(u.jd_count || 0) +
          Number(u.interview_count || 0),
        counts: {
          conversations: Number(u.conversations_count || 0),
          resumes: Number(u.resumes_count || 0),
          coverLetters: Number(u.cover_letters_count || 0),
          resumeAnalyses: Number(u.analyses_count || 0),
          jdAnalyses: Number(u.jd_count || 0),
          interviewSessions: Number(u.interview_count || 0),
        },
      })),
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
      },
    });
  });

  app.patch('/api/admin/users/:id/status', adminRouter, (req: AdminAuthedRequest, res) => {
    const targetId = Number(req.params.id);
    if (!Number.isInteger(targetId) || targetId <= 0) {
      res.status(400).json({ error: 'Invalid user ID.' });
      return;
    }
    const body = req.body;
    if (!body || typeof body !== 'object' || typeof body.isActive !== 'boolean') {
      res.status(400).json({ error: 'isActive boolean field is required.' });
      return;
    }
    const isActive = body.isActive;
    const adminId = req.authUser!.id;

    if (!isActive && targetId === adminId) {
      res.status(400).json({ error: 'You cannot deactivate your own administrator account.' });
      return;
    }

    const target = db
      .prepare('SELECT id, email, role, is_active FROM users WHERE id = ?;')
      .get(targetId) as { id: number; email: string; role: string; is_active: number } | undefined;
    if (!target) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    if (!isActive && target.role === 'admin' && target.is_active === 1 && countActiveAdmins(db) <= 1) {
      res.status(400).json({ error: 'Cannot deactivate the last active administrator.' });
      return;
    }

    db.prepare("UPDATE users SET is_active = ?, updated_at = datetime('now') WHERE id = ?;").run(
      isActive ? 1 : 0,
      targetId,
    );

    let revokedSessions = 0;
    if (!isActive) {
      const info = db
        .prepare("UPDATE user_sessions SET revoked_at = datetime('now') WHERE user_id = ? AND revoked_at IS NULL;")
        .run(targetId);
      revokedSessions = Number(info.changes || 0);
    }

    logAdminActivity(db, adminId, isActive ? 'user.activate' : 'user.deactivate', 'user', String(targetId), {
      email: target.email,
      revokedSessions,
    });

    res.json({
      id: targetId,
      isActive,
      revokedSessions,
    });
  });

  app.patch('/api/admin/users/:id/role', adminRouter, (req: AdminAuthedRequest, res) => {
    const targetId = Number(req.params.id);
    if (!Number.isInteger(targetId) || targetId <= 0) {
      res.status(400).json({ error: 'Invalid user ID.' });
      return;
    }
    const role = String(req.body?.role || '').trim().toLowerCase();
    if (role !== 'user' && role !== 'admin') {
      res.status(400).json({ error: "Role must be either 'user' or 'admin'." });
      return;
    }
    const adminId = req.authUser!.id;

    if (role === 'user' && targetId === adminId) {
      res.status(400).json({ error: 'You cannot remove administrator privileges from your own account.' });
      return;
    }

    const target = db
      .prepare('SELECT id, email, role, is_active FROM users WHERE id = ?;')
      .get(targetId) as { id: number; email: string; role: string; is_active: number } | undefined;
    if (!target) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    if (role === 'user' && target.role === 'admin' && target.is_active === 1 && countActiveAdmins(db) <= 1) {
      res.status(400).json({ error: 'Cannot demote the last active administrator.' });
      return;
    }

    db.prepare("UPDATE users SET role = ?, updated_at = datetime('now') WHERE id = ?;").run(role, targetId);

    let revokedAdminSessions = 0;
    if (role === 'user' && target.role === 'admin') {
      const info = db
        .prepare(
          "UPDATE user_sessions SET revoked_at = datetime('now') WHERE user_id = ? AND session_scope = 'admin' AND revoked_at IS NULL;",
        )
        .run(targetId);
      revokedAdminSessions = Number(info.changes || 0);
    }

    logAdminActivity(db, adminId, 'user.role_change', 'user', String(targetId), {
      email: target.email,
      previousRole: target.role,
      newRole: role,
      revokedAdminSessions,
    });

    res.json({
      id: targetId,
      role,
      revokedAdminSessions,
    });
  });

  // --- AI Usage Monitoring (no API keys, no prompts) ---
  app.get('/api/admin/ai-usage', adminRouter, (req, res) => {
    const range = String(req.query.range || '14d').trim().toLowerCase();
    const days = range === '7d' ? 7 : range === '30d' ? 30 : 14;
    const featureFilter = String(req.query.feature || 'all').trim().toLowerCase();
    const statusFilter = String(req.query.status || 'all').trim().toLowerCase();

    const where: string[] = ["datetime(l.created_at) >= datetime('now', ?)"];
    const params: Array<string | number> = [`-${days} days`];

    if (ALLOWED_AI_FEATURES.has(featureFilter)) {
      where.push('l.feature = ?');
      params.push(featureFilter);
    }
    if (statusFilter === 'success' || statusFilter === 'error') {
      where.push('l.status = ?');
      params.push(statusFilter);
    }

    const whereSql = `WHERE ${where.join(' AND ')}`;
    const summaryRow = db
      .prepare(
        `SELECT COUNT(*) AS total,
                SUM(CASE WHEN l.status = 'success' THEN 1 ELSE 0 END) AS successes,
                SUM(CASE WHEN l.status = 'error' THEN 1 ELSE 0 END) AS errors,
                AVG(l.latency_ms) AS avg_latency
         FROM ai_usage_logs l
         ${whereSql};`,
      )
      .get(...params) as Record<string, unknown>;

    const total = Number(summaryRow.total || 0);
    const successes = Number(summaryRow.successes || 0);
    const errors = Number(summaryRow.errors || 0);

    const byFeature = db
      .prepare(
        `SELECT l.feature,
                COUNT(*) AS total,
                SUM(CASE WHEN l.status = 'error' THEN 1 ELSE 0 END) AS errors,
                ROUND(AVG(l.latency_ms)) AS avg_latency
         FROM ai_usage_logs l
         WHERE datetime(l.created_at) >= datetime('now', ?)
         GROUP BY l.feature
         ORDER BY total DESC;`,
      )
      .all(`-${days} days`) as Array<Record<string, unknown>>;

    const trendRows = db
      .prepare(
        `SELECT substr(l.created_at, 1, 10) AS bucket, COUNT(*) AS cnt
         FROM ai_usage_logs l
         ${whereSql}
         GROUP BY bucket
         ORDER BY bucket ASC;`,
      )
      .all(...params) as Array<{ bucket: string; cnt: number }>;

    const recentLogs = db
      .prepare(
        `SELECT l.id, l.feature, l.model, l.status, l.http_status, l.error_code, l.latency_ms, l.created_at,
                u.email AS user_email
         FROM ai_usage_logs l
         LEFT JOIN users u ON u.id = l.user_id
         ${whereSql}
         ORDER BY l.id DESC
         LIMIT 50;`,
      )
      .all(...params) as Array<Record<string, unknown>>;

    res.json({
      range: `${days}d`,
      aiConfigured: Boolean(deps.resolveApiKey()),
      activeModel: deps.resolveModel(),
      summary: {
        total,
        successes,
        errors,
        errorRate: total > 0 ? Number(((errors / total) * 100).toFixed(1)) : 0,
        avgLatencyMs: Math.round(Number(summaryRow.avg_latency || 0)),
      },
      byFeature: byFeature.map((r) => ({
        feature: String(r.feature),
        total: Number(r.total || 0),
        errors: Number(r.errors || 0),
        avgLatencyMs: Number(r.avg_latency || 0),
      })),
      trend: fillDateSeries(days, trendRows),
      logs: recentLogs.map((r) => ({
        id: Number(r.id),
        feature: String(r.feature),
        model: String(r.model || ''),
        status: r.status === 'error' ? 'error' : 'success',
        httpStatus: Number(r.http_status || 0),
        errorCode: String(r.error_code || ''),
        latencyMs: Number(r.latency_ms || 0),
        userEmail: r.user_email ? String(r.user_email) : 'Deleted user',
        createdAt: String(r.created_at),
      })),
    });
  });

  // --- Feedback Management ---
  app.get('/api/admin/feedback', adminRouter, (req, res) => {
    const statusFilter = String(req.query.status || 'all').trim().toLowerCase();
    const categoryFilter = String(req.query.category || 'all').trim().toLowerCase();
    const q = String(req.query.q || '').trim().slice(0, 120);

    const where: string[] = [];
    const params: Array<string | number> = [];

    if (ALLOWED_FEEDBACK_STATUSES.has(statusFilter)) {
      where.push('f.status = ?');
      params.push(statusFilter);
    }
    if (ALLOWED_FEEDBACK_CATEGORIES.has(categoryFilter)) {
      where.push('f.category = ?');
      params.push(categoryFilter);
    }
    if (q) {
      const like = `%${q.toLowerCase()}%`;
      where.push('(LOWER(f.subject) LIKE ? OR LOWER(f.message) LIKE ? OR LOWER(COALESCE(u.email, \'\')) LIKE ?)');
      params.push(like, like, like);
    }

    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const rows = db
      .prepare(
        `SELECT f.id, f.category, f.rating, f.subject, f.message, f.status, f.admin_note,
                f.created_at, f.updated_at, u.email AS user_email, u.full_name AS user_name
         FROM user_feedback f
         LEFT JOIN users u ON u.id = f.user_id
         ${whereSql}
         ORDER BY f.id DESC
         LIMIT 100;`,
      )
      .all(...params) as Array<Record<string, unknown>>;

    const ratingRows = db
      .prepare('SELECT rating, COUNT(*) AS cnt FROM user_feedback GROUP BY rating ORDER BY rating ASC;')
      .all() as Array<{ rating: number; cnt: number }>;
    const ratingDistribution = [1, 2, 3, 4, 5].map((rating) => ({
      rating,
      count: Number(ratingRows.find((r) => Number(r.rating) === rating)?.cnt || 0),
    }));
    const avgRow = db
      .prepare('SELECT COUNT(*) AS cnt, AVG(rating) AS avg_rating FROM user_feedback;')
      .get() as { cnt?: number; avg_rating?: number };

    res.json({
      summary: {
        total: Number(avgRow?.cnt || 0),
        avgRating: avgRow?.avg_rating ? Number(Number(avgRow.avg_rating).toFixed(2)) : 0,
        ratingDistribution,
      },
      items: rows.map((r) => ({
        id: Number(r.id),
        category: String(r.category),
        rating: Number(r.rating),
        subject: String(r.subject),
        message: String(r.message),
        status: String(r.status),
        adminNote: String(r.admin_note || ''),
        userEmail: r.user_email ? String(r.user_email) : 'Deleted user',
        userName: r.user_name ? String(r.user_name) : 'Former User',
        createdAt: String(r.created_at),
        updatedAt: String(r.updated_at),
      })),
    });
  });

  app.patch('/api/admin/feedback/:id', adminRouter, (req: AdminAuthedRequest, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid feedback ID.' });
      return;
    }
    const existing = db.prepare('SELECT id, status FROM user_feedback WHERE id = ?;').get(id) as
      | { id: number; status: string }
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Feedback entry not found.' });
      return;
    }

    const status = String(req.body?.status || existing.status).trim().toLowerCase();
    if (!ALLOWED_FEEDBACK_STATUSES.has(status)) {
      res.status(400).json({ error: 'Status must be open, reviewed, or resolved.' });
      return;
    }
    const adminNote = String(req.body?.adminNote ?? '').trim().slice(0, 1000);

    db.prepare(
      "UPDATE user_feedback SET status = ?, admin_note = ?, updated_at = datetime('now') WHERE id = ?;",
    ).run(status, adminNote, id);

    logAdminActivity(db, req.authUser!.id, 'feedback.update', 'feedback', String(id), {
      previousStatus: existing.status,
      newStatus: status,
    });

    res.json({ id, status, adminNote });
  });

  // --- Reports & Analytics ---
  app.get('/api/admin/reports', adminRouter, (req, res) => {
    const period = String(req.query.period || 'daily').trim().toLowerCase();
    const safePeriod = period === 'weekly' || period === 'monthly' ? period : 'daily';

    const expr =
      safePeriod === 'monthly'
        ? "strftime('%Y-%m', created_at)"
        : safePeriod === 'weekly'
          ? "strftime('%Y-W%W', created_at)"
          : 'substr(created_at, 1, 10)';

    const windowClause =
      safePeriod === 'monthly'
        ? "datetime(created_at) >= datetime('now', '-365 days')"
        : safePeriod === 'weekly'
          ? "datetime(created_at) >= datetime('now', '-84 days')"
          : "datetime(created_at) >= datetime('now', '-30 days')";

    const querySeries = (table: string) =>
      db
        .prepare(
          `SELECT ${expr} AS bucket, COUNT(*) AS cnt
           FROM ${table}
           WHERE ${windowClause}
           GROUP BY bucket
           ORDER BY bucket ASC;`,
        )
        .all() as Array<{ bucket: string; cnt: number }>;

    const registrations = querySeries('users');
    const conversations = querySeries('chat_sessions');
    const resumes = querySeries('resumes');
    const analyses = querySeries('resume_analyses');
    const coverLetters = querySeries('cover_letters');
    const interviews = querySeries('interview_sessions');
    const jdAnalyses = querySeries('jd_analyses');

    const mergeBuckets = (list: Array<{ bucket: string; cnt: number }>) => {
      const m = new Map<string, number>();
      for (const r of list) m.set(String(r.bucket), Number(r.cnt || 0));
      return m;
    };

    const allBuckets = new Set<string>();
    for (const arr of [registrations, conversations, resumes, analyses, coverLetters, interviews, jdAnalyses]) {
      for (const r of arr) allBuckets.add(String(r.bucket));
    }
    const sortedBuckets = Array.from(allBuckets).sort();
    const mReg = mergeBuckets(registrations);
    const mChat = mergeBuckets(conversations);
    const mRes = mergeBuckets(resumes);
    const mAna = mergeBuckets(analyses);
    const mCov = mergeBuckets(coverLetters);
    const mInt = mergeBuckets(interviews);
    const mJd = mergeBuckets(jdAnalyses);

    const rows = sortedBuckets.map((bucket) => ({
      bucket,
      registrations: mReg.get(bucket) || 0,
      conversations: mChat.get(bucket) || 0,
      resumes: mRes.get(bucket) || 0,
      resumeAnalyses: mAna.get(bucket) || 0,
      coverLetters: mCov.get(bucket) || 0,
      interviews: mInt.get(bucket) || 0,
      jdAnalyses: mJd.get(bucket) || 0,
    }));

    const totals = rows.reduce(
      (acc, r) => ({
        registrations: acc.registrations + r.registrations,
        conversations: acc.conversations + r.conversations,
        resumes: acc.resumes + r.resumes,
        resumeAnalyses: acc.resumeAnalyses + r.resumeAnalyses,
        coverLetters: acc.coverLetters + r.coverLetters,
        interviews: acc.interviews + r.interviews,
        jdAnalyses: acc.jdAnalyses + r.jdAnalyses,
      }),
      {
        registrations: 0,
        conversations: 0,
        resumes: 0,
        resumeAnalyses: 0,
        coverLetters: 0,
        interviews: 0,
        jdAnalyses: 0,
      },
    );

    res.json({
      period: safePeriod,
      rows,
      totals,
    });
  });

  // --- System Health & Safe App Settings ---
  app.get('/api/admin/settings', adminRouter, (_req, res) => {
    const dbPath = resolveSqliteDbPath();
    let dbSizeBytes = 0;
    try {
      dbSizeBytes = fs.statSync(dbPath).size;
    } catch {
      dbSizeBytes = 0;
    }
    const dbOk = checkSqliteHealth();
    let integrity = 'unknown';
    let journalMode = 'unknown';
    try {
      const integ = db.prepare('PRAGMA integrity_check;').get() as { integrity_check?: string } | undefined;
      integrity = String(integ?.integrity_check || 'unknown');
      const jm = db.prepare('PRAGMA journal_mode;').get() as { journal_mode?: string } | undefined;
      journalMode = String(jm?.journal_mode || 'unknown');
    } catch {
      // ignore pragma failure
    }

    const settings = getAppSettings(db);
    res.json({
      system: {
        environment: process.env.NODE_ENV || 'development',
        nodeVersion: process.version,
        uptimeSeconds: Math.round(process.uptime()),
        database: {
          connected: dbOk,
          engine: 'sqlite',
          journalMode,
          integrity,
          sizeBytes: dbSizeBytes,
        },
        ai: {
          configured: Boolean(deps.resolveApiKey()),
          provider: 'gemini',
          model: deps.resolveModel(),
          retryEnabled: deps.getAiRetryEnabled(),
        },
        envAdminConfigured: Boolean(getEnvAdminCredentials()),
      },
      settings: {
        allow_registrations: settings.allow_registrations !== 'false',
        maintenance_banner: settings.maintenance_banner || '',
        support_email: settings.support_email || '',
        max_upload_mb: parsePositiveInt(settings.max_upload_mb, 5, 1, 5),
        ai_retry_enabled: settings.ai_retry_enabled !== 'false',
      },
    });
  });

  app.put('/api/admin/settings', adminRouter, (req: AdminAuthedRequest, res) => {
    const body = req.body;
    if (!body || typeof body !== 'object') {
      res.status(400).json({ error: 'Request body must be a JSON object.' });
      return;
    }

    const allowRegistrations =
      typeof body.allow_registrations === 'boolean'
        ? body.allow_registrations
        : DEFAULT_APP_SETTINGS.allow_registrations !== 'false';
    const aiRetryEnabled =
      typeof body.ai_retry_enabled === 'boolean'
        ? body.ai_retry_enabled
        : DEFAULT_APP_SETTINGS.ai_retry_enabled !== 'false';
    const maintenanceBanner = String(body.maintenance_banner ?? '').replace(/\s+/g, ' ').trim().slice(0, 240);
    const supportEmailRaw = String(body.support_email ?? '').trim().slice(0, 160);
    if (supportEmailRaw) {
      const { error } = normalizeAndValidateEmail(supportEmailRaw);
      if (error) {
        res.status(400).json({ error: 'Support email must be a valid email address.' });
        return;
      }
    }
    const rawMaxUpload =
      body.max_upload_mb === undefined || body.max_upload_mb === ''
        ? 5
        : Number(body.max_upload_mb);
    if (!Number.isInteger(rawMaxUpload) || rawMaxUpload < 1 || rawMaxUpload > 5) {
      res.status(400).json({ error: 'Max resume upload size must be an integer between 1 and 5 MB.' });
      return;
    }
    const maxUploadMb = rawMaxUpload;

    const adminId = req.authUser!.id;
    const upsert = db.prepare(
      `INSERT INTO app_settings (key, value, updated_by, updated_at)
       VALUES (?, ?, ?, datetime('now'))
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_by = excluded.updated_by, updated_at = datetime('now');`,
    );
    upsert.run('allow_registrations', String(allowRegistrations), adminId);
    upsert.run('maintenance_banner', maintenanceBanner, adminId);
    upsert.run('support_email', supportEmailRaw, adminId);
    upsert.run('max_upload_mb', String(maxUploadMb), adminId);
    upsert.run('ai_retry_enabled', String(aiRetryEnabled), adminId);

    logAdminActivity(db, adminId, 'settings.update', 'app_settings', 'global', {
      allow_registrations: allowRegistrations,
      max_upload_mb: maxUploadMb,
      ai_retry_enabled: aiRetryEnabled,
      hasMaintenanceBanner: Boolean(maintenanceBanner),
    });

    res.json({
      settings: {
        allow_registrations: allowRegistrations,
        maintenance_banner: maintenanceBanner,
        support_email: supportEmailRaw,
        max_upload_mb: maxUploadMb,
        ai_retry_enabled: aiRetryEnabled,
      },
    });
  });

  // --- Admin Activity Logs ---
  app.get('/api/admin/audit-logs', adminRouter, (req, res) => {
    const actionFilter = String(req.query.action || '').trim().slice(0, 80);
    const limit = parsePositiveInt(req.query.limit, 60, 10, 200);
    const whereSql = actionFilter ? 'WHERE l.action LIKE ?' : '';
    const params = actionFilter ? [`%${actionFilter}%`, limit] : [limit];

    const rows = db
      .prepare(
        `SELECT l.id, l.action, l.target_type, l.target_id, l.details_json, l.created_at,
                u.email AS admin_email, u.full_name AS admin_name
         FROM admin_activity_logs l
         LEFT JOIN users u ON u.id = l.admin_user_id
         ${whereSql}
         ORDER BY l.id DESC
         LIMIT ?;`,
      )
      .all(...params) as Array<Record<string, unknown>>;

    res.json({
      logs: rows.map((r) => {
        let details: Record<string, unknown> = {};
        try {
          details = JSON.parse(String(r.details_json || '{}'));
        } catch {
          details = {};
        }
        return {
          id: Number(r.id),
          action: String(r.action),
          targetType: String(r.target_type || ''),
          targetId: String(r.target_id || ''),
          details,
          adminEmail: r.admin_email ? String(r.admin_email) : 'System',
          adminName: r.admin_name ? String(r.admin_name) : 'System',
          createdAt: String(r.created_at),
        };
      }),
    });
  });
}
