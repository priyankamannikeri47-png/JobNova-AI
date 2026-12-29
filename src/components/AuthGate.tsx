import React, { useState } from 'react';
import { Lock, ShieldCheck, UserPlus, X } from 'lucide-react';
import type { AuthProfile, AuthUser, UserStats } from '../db/sqliteAuth';
import { resolveApiUrl } from '../lib/authClient';

export interface AuthSessionPayload {
  token: string;
  expiresAt: string;
  sessionId: number;
  user: AuthUser;
  profile: AuthProfile;
  stats: UserStats;
}

interface AuthGateProps {
  externalError?: string | null;
  onAuthenticated: (payload: AuthSessionPayload) => void;
  onClose?: () => void;
}

function JobNovaLogoMark({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="authLogoGrad" x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2563EB" />
          <stop offset="100%" stopColor="#1E3A8A" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="8" fill="url(#authLogoGrad)" />
      <path
        d="M16 6.5L18.3 12.7L24.5 15L18.3 17.3L16 23.5L13.7 17.3L7.5 15L13.7 12.7L16 6.5Z"
        fill="#FFFFFF"
      />
    </svg>
  );
}

export default function AuthGate({ externalError, onAuthenticated, onClose }: AuthGateProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regTargetRole, setRegTargetRole] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirm, setRegConfirm] = useState('');

  const displayError = errorMsg || externalError || null;

  const switchMode = (next: 'login' | 'register') => {
    setMode(next);
    setErrorMsg(null);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setErrorMsg(null);

    const email = loginEmail.trim().toLowerCase();
    if (!email || !loginPassword) {
      setErrorMsg('Please enter both your email address and password.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch(resolveApiUrl('/api/auth/login'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password: loginPassword }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.token || !data.user) {
        throw new Error(data.error || 'Unable to sign in. Please verify your credentials.');
      }
      setLoginPassword('');
      onAuthenticated(data as AuthSessionPayload);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to sign in right now.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setErrorMsg(null);

    const fullName = regName.trim();
    const email = regEmail.trim().toLowerCase();
    if (fullName.length < 2) {
      setErrorMsg('Full name must be at least 2 characters long.');
      return;
    }
    if (!email) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }
    if (regPassword.length < 8 || !/[A-Za-z]/.test(regPassword) || !/\d/.test(regPassword)) {
      setErrorMsg('Password must be at least 8 characters with at least one letter and one number.');
      return;
    }
    if (regPassword !== regConfirm) {
      setErrorMsg('Password confirmation does not match.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch(resolveApiUrl('/api/auth/register'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName,
          email,
          targetRole: regTargetRole.trim(),
          password: regPassword,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.token || !data.user) {
        throw new Error(data.error || 'Unable to create account.');
      }
      setRegPassword('');
      setRegConfirm('');
      onAuthenticated(data as AuthSessionPayload);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Registration failed. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="authGateTitle"
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-950/75 p-3 backdrop-blur-sm sm:items-center sm:p-4"
    >
      <div className="my-auto w-full max-w-[440px] rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900 sm:p-6">
        <div className="mb-3 flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <JobNovaLogoMark size={38} />
            <div>
              <h1 id="authGateTitle" className="text-xl font-extrabold tracking-tight text-slate-900 dark:text-slate-50">
                JobNova AI
              </h1>
              <p className="text-xs font-semibold text-blue-700 dark:text-blue-400">
                Your Future, Your Career, Your Success.
              </p>
            </div>
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close dialog"
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 transition-colors"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        <p className="mb-4 text-[13.5px] leading-relaxed text-slate-600 dark:text-slate-300">
          Sign in or create an account to save your conversations, resumes, cover letters, and interview practice securely in SQLite.
        </p>

        <div
          role="tablist"
          className="mb-4 grid grid-cols-2 gap-1 rounded-lg border border-slate-200 bg-slate-100 p-1 dark:border-slate-700 dark:bg-slate-800"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'login'}
            onClick={() => switchMode('login')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-2 text-[13px] font-semibold transition-colors ${
              mode === 'login'
                ? 'bg-white text-blue-700 shadow-xs dark:bg-slate-900 dark:text-blue-400'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
            }`}
          >
            <Lock className="h-3.5 w-3.5" />
            <span>Sign In</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'register'}
            onClick={() => switchMode('register')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-2 text-[13px] font-semibold transition-colors ${
              mode === 'register'
                ? 'bg-white text-blue-700 shadow-xs dark:bg-slate-900 dark:text-blue-400'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
            }`}
          >
            <UserPlus className="h-3.5 w-3.5" />
            <span>Create Account</span>
          </button>
        </div>

        {displayError && (
          <div
            role="alert"
            className="mb-4 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-[13px] font-medium text-red-700 dark:border-red-500/40 dark:bg-red-500/15 dark:text-red-300"
          >
            {displayError}
          </div>
        )}

        {mode === 'login' ? (
          <form onSubmit={handleLogin} className="flex flex-col gap-3.5" noValidate>
            <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
              <span>Email Address</span>
              <input
                type="email"
                autoComplete="email"
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                required
                placeholder="student@example.com"
                className="h-10 rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm font-normal text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
              <span>Password</span>
              <input
                type="password"
                autoComplete="current-password"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                required
                placeholder="Enter your password"
                className="h-10 rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm font-normal text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </label>
            <button
              type="submit"
              disabled={isSubmitting}
              className="mt-1 inline-flex h-10 w-full items-center justify-center rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              {isSubmitting ? 'Signing in...' : 'Sign In'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleRegister} className="flex flex-col gap-3" noValidate>
            <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
              <span>Full Name *</span>
              <input
                type="text"
                autoComplete="name"
                maxLength={120}
                value={regName}
                onChange={(e) => setRegName(e.target.value)}
                required
                placeholder="Alex Rivera"
                className="h-10 rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm font-normal text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
              <span>Email Address *</span>
              <input
                type="email"
                autoComplete="email"
                maxLength={160}
                value={regEmail}
                onChange={(e) => setRegEmail(e.target.value)}
                required
                placeholder="alex@example.com"
                className="h-10 rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm font-normal text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
              <span>Target Role (Optional)</span>
              <input
                type="text"
                maxLength={120}
                value={regTargetRole}
                onChange={(e) => setRegTargetRole(e.target.value)}
                placeholder="e.g., Junior Software Developer"
                className="h-10 rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm font-normal text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
              <span>Password * (min 8 chars, letters + numbers)</span>
              <input
                type="password"
                autoComplete="new-password"
                minLength={8}
                maxLength={128}
                value={regPassword}
                onChange={(e) => setRegPassword(e.target.value)}
                required
                placeholder="Create a strong password"
                className="h-10 rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm font-normal text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
              <span>Confirm Password *</span>
              <input
                type="password"
                autoComplete="new-password"
                minLength={8}
                maxLength={128}
                value={regConfirm}
                onChange={(e) => setRegConfirm(e.target.value)}
                required
                placeholder="Re-enter your password"
                className="h-10 rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm font-normal text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </label>
            <button
              type="submit"
              disabled={isSubmitting}
              className="mt-1 inline-flex h-10 w-full items-center justify-center rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              {isSubmitting ? 'Creating account...' : 'Create Account'}
            </button>
          </form>
        )}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
          <div className="flex min-w-0 items-center gap-2">
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span>Passwords are scrypt-hashed and session tokens stay in memory.</span>
          </div>
          <a
            href="#admin"
            className="shrink-0 font-semibold text-blue-700 hover:underline dark:text-blue-400"
          >
            Admin Console
          </a>
        </div>
      </div>
    </div>
  );
}
