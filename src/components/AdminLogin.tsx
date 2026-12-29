import React, { useEffect, useState } from 'react';
import { ArrowLeft, KeyRound, Lock, ShieldAlert, ShieldCheck } from 'lucide-react';
import { adminFetch, setAdminAuthToken } from '../lib/adminAuthClient';
import type { AuthUser } from '../db/sqliteAuth';

interface AdminLoginProps {
  externalError?: string | null;
  onAuthenticated: (admin: AuthUser) => void;
  onBackToApp: () => void;
}

export default function AdminLogin({
  externalError,
  onAuthenticated,
  onBackToApp,
}: AdminLoginProps) {
  const [checkingStatus, setCheckingStatus] = useState(true);
  const [setupRequired, setSetupRequired] = useState(false);
  const [envAdminConfigured, setEnvAdminConfigured] = useState(false);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(externalError || null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setErrorMsg(externalError || null);
  }, [externalError]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await adminFetch('/api/admin/auth/status');
        const data = await res.json().catch(() => ({}));
        if (!active) return;
        setSetupRequired(Boolean(data.setupRequired));
        setEnvAdminConfigured(Boolean(data.envAdminConfigured));
      } catch {
        if (!active) return;
        setErrorMsg('Unable to reach the admin authentication service.');
      } finally {
        if (active) setCheckingStatus(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const res = await adminFetch('/api/admin/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.token || !data.admin) {
        setErrorMsg(data.error || 'Administrator sign in failed.');
        return;
      }
      setAdminAuthToken(String(data.token));
      onAuthenticated(data.admin as AuthUser);
    } catch {
      setErrorMsg('Network error while contacting the admin service.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (password !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await adminFetch('/api/admin/auth/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: fullName.trim(),
          email: email.trim(),
          password,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.token || !data.admin) {
        setErrorMsg(data.error || 'Initial administrator setup failed.');
        return;
      }
      setAdminAuthToken(String(data.token));
      onAuthenticated(data.admin as AuthUser);
    } catch {
      setErrorMsg('Network error while completing administrator setup.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen w-full items-center justify-center bg-slate-100 p-4 dark:bg-slate-950">
      <div className="w-full max-w-[440px] rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-white dark:bg-blue-600">
              <Lock className="h-4.5 w-4.5" />
            </span>
            <div>
              <h1 className="text-base font-bold leading-tight text-slate-900 dark:text-slate-50">
                JobNova Admin Console
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Restricted operations portal
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onBackToApp}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            App
          </button>
        </div>

        {checkingStatus ? (
          <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
            Verifying administrator portal status...
          </div>
        ) : (
          <>
            {setupRequired ? (
              <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
                <div className="mb-1 flex items-center gap-1.5 font-semibold">
                  <KeyRound className="h-3.5 w-3.5 shrink-0" />
                  <span>One-Time Initial Administrator Setup</span>
                </div>
                <p>
                  No administrator account exists yet. Create the primary admin account now.
                  Public admin registration is permanently disabled once claimed.
                </p>
              </div>
            ) : (
              <p className="mb-4 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                Sign in with an authorized administrator account.
                {envAdminConfigured
                  ? ' Environment-configured administrator credentials are active.'
                  : ' Public admin registration is disabled.'}
              </p>
            )}

            {errorMsg && (
              <div
                role="alert"
                className="mb-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
              >
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {setupRequired ? (
              <form onSubmit={handleSetup} className="flex flex-col gap-3.5">
                <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                  <span>Administrator Name *</span>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={120}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Primary Administrator"
                    className="h-10 rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm font-normal text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </label>
                <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                  <span>Dedicated Admin Email *</span>
                  <input
                    type="email"
                    required
                    autoComplete="username"
                    maxLength={160}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@company.com"
                    className="h-10 rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm font-normal text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </label>
                <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                  <span>Password * (min 8 chars, letters + numbers)</span>
                  <input
                    type="password"
                    required
                    autoComplete="new-password"
                    minLength={8}
                    maxLength={128}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Create a strong admin password"
                    className="h-10 rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm font-normal text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </label>
                <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                  <span>Confirm Password *</span>
                  <input
                    type="password"
                    required
                    autoComplete="new-password"
                    minLength={8}
                    maxLength={128}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter admin password"
                    className="h-10 rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm font-normal text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </label>
                <button
                  type="submit"
                  disabled={submitting}
                  className="mt-1 inline-flex h-10 w-full items-center justify-center rounded-lg bg-slate-900 px-4 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-500"
                >
                  {submitting ? 'Claiming admin access...' : 'Complete Initial Setup'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleLogin} className="flex flex-col gap-3.5">
                <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                  <span>Administrator Email</span>
                  <input
                    type="email"
                    required
                    autoComplete="username"
                    maxLength={160}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@company.com"
                    className="h-10 rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm font-normal text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </label>
                <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                  <span>Password</span>
                  <input
                    type="password"
                    required
                    autoComplete="current-password"
                    maxLength={128}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter administrator password"
                    className="h-10 rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm font-normal text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </label>
                <button
                  type="submit"
                  disabled={submitting}
                  className="mt-1 inline-flex h-10 w-full items-center justify-center rounded-lg bg-slate-900 px-4 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-500"
                >
                  {submitting ? 'Signing in...' : 'Sign In to Admin Console'}
                </button>
              </form>
            )}

            <div className="mt-4 flex items-center gap-2 border-t border-slate-200 pt-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span>Admin sessions are scoped separately, expire in 8 hours, and stay strictly in memory.</span>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
