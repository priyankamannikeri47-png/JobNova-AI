import React, { useCallback, useEffect, useRef, useState } from 'react';
import { LogOut, RefreshCw, ShieldCheck } from 'lucide-react';
import type { AuthProfile, AuthUser, UserStats } from '../db/sqliteAuth';
import { authFetch, getMemoryAuthToken } from '../lib/authClient';

interface SessionRow {
  id: number;
  userAgent: string;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: string;
  revokedAt: string | null;
  isActive: boolean;
  isCurrent: boolean;
}

interface ProfileWorkspaceProps {
  user: AuthUser;
  profile: AuthProfile;
  stats: UserStats;
  onProfileUpdated: (data: { user: AuthUser; profile: AuthProfile; stats: UserStats }) => void;
  onRequestLogout: () => void;
}

function formatTs(raw: string | null | undefined): string {
  if (!raw) return '—';
  return String(raw).replace('T', ' ').slice(0, 16);
}

export default function ProfileWorkspace({
  user,
  profile,
  stats,
  onProfileUpdated,
  onRequestLogout,
}: ProfileWorkspaceProps) {
  const [fullName, setFullName] = useState(user.fullName || '');
  const [headline, setHeadline] = useState(profile.headline || '');
  const [phone, setPhone] = useState(profile.phone || '');
  const [location, setLocation] = useState(profile.location || '');
  const [educationLevel, setEducationLevel] = useState(profile.educationLevel || '');
  const [university, setUniversity] = useState(profile.university || '');
  const [graduationYear, setGraduationYear] = useState(profile.graduationYear || '');
  const [targetRole, setTargetRole] = useState(profile.targetRole || '');
  const [skillsSummary, setSkillsSummary] = useState(profile.skillsSummary || '');
  const [bio, setBio] = useState(profile.bio || '');
  const [linkedinUrl, setLinkedinUrl] = useState(profile.linkedinUrl || '');
  const [portfolioUrl, setPortfolioUrl] = useState(profile.portfolioUrl || '');

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isUpdatingPwd, setIsUpdatingPwd] = useState(false);
  const [banner, setBanner] = useState<{ text: string; type: 'info' | 'error' | 'success' } | null>(null);

  useEffect(() => {
    setFullName(user.fullName || '');
    setHeadline(profile.headline || '');
    setPhone(profile.phone || '');
    setLocation(profile.location || '');
    setEducationLevel(profile.educationLevel || '');
    setUniversity(profile.university || '');
    setGraduationYear(profile.graduationYear || '');
    setTargetRole(profile.targetRole || '');
    setSkillsSummary(profile.skillsSummary || '');
    setBio(profile.bio || '');
    setLinkedinUrl(profile.linkedinUrl || '');
    setPortfolioUrl(profile.portfolioUrl || '');
  }, [user, profile]);

  const onProfileUpdatedRef = useRef(onProfileUpdated);
  onProfileUpdatedRef.current = onProfileUpdated;
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const refreshAll = useCallback(async () => {
    const tokenAtStart = getMemoryAuthToken();
    if (!tokenAtStart) return;
    try {
      const [profileRes, sessRes] = await Promise.all([
        authFetch('/api/profile'),
        authFetch('/api/auth/sessions'),
      ]);
      if (!mountedRef.current || getMemoryAuthToken() !== tokenAtStart) return;
      if (profileRes.ok) {
        const pData = await profileRes.json().catch(() => ({}));
        if (!mountedRef.current || getMemoryAuthToken() !== tokenAtStart) return;
        if (pData.user && pData.profile && pData.stats) {
          onProfileUpdatedRef.current({ user: pData.user, profile: pData.profile, stats: pData.stats });
        }
      }
      if (sessRes.ok) {
        const sData = await sessRes.json().catch(() => ({}));
        if (!mountedRef.current || getMemoryAuthToken() !== tokenAtStart) return;
        setSessions(Array.isArray(sData.sessions) ? sData.sessions : []);
      }
    } catch {
      // Preserve currently shown state on transient failure
    }
  }, []);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSavingProfile) return;
    setBanner(null);
    setIsSavingProfile(true);
    try {
      const res = await authFetch('/api/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: fullName.trim(),
          headline: headline.trim(),
          phone: phone.trim(),
          location: location.trim(),
          educationLevel: educationLevel.trim(),
          university: university.trim(),
          graduationYear: graduationYear.trim(),
          targetRole: targetRole.trim(),
          skillsSummary: skillsSummary.trim(),
          bio: bio.trim(),
          linkedinUrl: linkedinUrl.trim(),
          portfolioUrl: portfolioUrl.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Unable to update profile.');
      }
      if (data.user && data.profile && data.stats) {
        onProfileUpdated({ user: data.user, profile: data.profile, stats: data.stats });
      }
      setBanner({ text: 'Profile saved successfully.', type: 'success' });
    } catch (err) {
      setBanner({
        text: err instanceof Error ? err.message : 'Unable to save profile.',
        type: 'error',
      });
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isUpdatingPwd) return;
    setBanner(null);

    if (!currentPassword) {
      setBanner({ text: 'Please enter your current password.', type: 'error' });
      return;
    }
    if (newPassword.length < 8 || !/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) {
      setBanner({
        text: 'New password must be at least 8 characters and include a letter and number.',
        type: 'error',
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      setBanner({ text: 'New password and confirmation do not match.', type: 'error' });
      return;
    }

    setIsUpdatingPwd(true);
    try {
      const res = await authFetch('/api/auth/password', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Unable to update password.');
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setBanner({ text: data.message || 'Password updated securely.', type: 'success' });
      await refreshAll();
    } catch (err) {
      setBanner({
        text: err instanceof Error ? err.message : 'Unable to update password.',
        type: 'error',
      });
    } finally {
      setIsUpdatingPwd(false);
    }
  };

  const handleRevokeSession = async (sessionId: number) => {
    setBanner(null);
    try {
      const res = await authFetch(`/api/auth/sessions/${sessionId}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Unable to revoke session.');
      setBanner({ text: 'Session signed out.', type: 'success' });
      await refreshAll();
    } catch (err) {
      setBanner({
        text: err instanceof Error ? err.message : 'Failed to revoke session.',
        type: 'error',
      });
    }
  };

  const handleLogoutOthers = async () => {
    setBanner(null);
    try {
      const res = await authFetch('/api/auth/logout-all', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ keepCurrent: true }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Unable to sign out other sessions.');
      setBanner({
        text:
          data.revokedCount > 0
            ? `Signed out ${data.revokedCount} other session(s).`
            : 'No other active sessions found.',
        type: 'success',
      });
      await refreshAll();
    } catch (err) {
      setBanner({
        text: err instanceof Error ? err.message : 'Failed to sign out other sessions.',
        type: 'error',
      });
    }
  };

  const statItems = [
    { label: 'Conversations', value: stats.conversations },
    { label: 'Chat Messages', value: stats.messages },
    { label: 'Saved Resumes', value: stats.resumes },
    { label: 'Cover Letters', value: stats.coverLetters },
    { label: 'Resume & JD Reports', value: stats.resumeAnalyses + stats.jdAnalyses },
    { label: 'Interview Packs', value: stats.interviewSessions },
  ];

  return (
    <div className="flex-1 overflow-y-auto px-5 py-7 md:px-7">
      <div className="mx-auto max-w-[1120px] space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="mb-1 text-2xl font-bold text-slate-900 dark:text-slate-50">
              Profile &amp; Account
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Manage your personal career profile, account password, and active SQLite sessions.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void refreshAll()}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={onRequestLogout}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-red-600 px-3 text-xs font-semibold text-white hover:bg-red-700"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>

        {banner && (
          <div
            role="status"
            className={`flex items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-[13px] font-medium ${
              banner.type === 'error'
                ? 'border-red-300 bg-red-50 text-red-700 dark:border-red-500/40 dark:bg-red-500/15 dark:text-red-300'
                : banner.type === 'success'
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300'
                  : 'border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-500/35 dark:bg-blue-500/15 dark:text-blue-200'
            }`}
          >
            <span>{banner.text}</span>
            <button type="button" onClick={() => setBanner(null)} className="text-xs underline">
              Dismiss
            </button>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {statItems.map((item) => (
            <div
              key={item.label}
              className="rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="text-2xl font-extrabold tabular-nums text-blue-700 dark:text-blue-400">
                {item.value}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">{item.label}</div>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <form
            onSubmit={handleSaveProfile}
            className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900"
          >
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-50">
                Career Profile Information
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Your personal details remain isolated to your authenticated SQLite account.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                <span>Full Name *</span>
                <input
                  type="text"
                  maxLength={120}
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="h-9 rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm font-normal text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                <span>Email Address</span>
                <input
                  type="email"
                  readOnly
                  value={user.email}
                  className="h-9 cursor-not-allowed rounded-lg border border-slate-200 bg-slate-100 px-3 text-sm font-normal text-slate-600 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-400"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                <span>Career Headline</span>
                <input
                  type="text"
                  maxLength={160}
                  placeholder="e.g., BCA Final-Year Student | Python & SQL"
                  value={headline}
                  onChange={(e) => setHeadline(e.target.value)}
                  className="h-9 rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm font-normal text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                <span>Target Role</span>
                <input
                  type="text"
                  maxLength={120}
                  placeholder="e.g., Junior Software Developer"
                  value={targetRole}
                  onChange={(e) => setTargetRole(e.target.value)}
                  className="h-9 rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm font-normal text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                <span>Phone</span>
                <input
                  type="text"
                  maxLength={40}
                  placeholder="+1 555 234 5678"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="h-9 rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm font-normal text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                <span>Location</span>
                <input
                  type="text"
                  maxLength={120}
                  placeholder="City, Country"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="h-9 rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm font-normal text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                <span>Education / Degree</span>
                <input
                  type="text"
                  maxLength={120}
                  placeholder="e.g., Bachelor of Computer Applications"
                  value={educationLevel}
                  onChange={(e) => setEducationLevel(e.target.value)}
                  className="h-9 rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm font-normal text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                <span>University / College</span>
                <input
                  type="text"
                  maxLength={160}
                  placeholder="Institution name"
                  value={university}
                  onChange={(e) => setUniversity(e.target.value)}
                  className="h-9 rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm font-normal text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                <span>Graduation Year</span>
                <input
                  type="text"
                  maxLength={20}
                  placeholder="e.g., 2027"
                  value={graduationYear}
                  onChange={(e) => setGraduationYear(e.target.value)}
                  className="h-9 rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm font-normal text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                <span>LinkedIn URL</span>
                <input
                  type="url"
                  maxLength={300}
                  placeholder="https://linkedin.com/in/..."
                  value={linkedinUrl}
                  onChange={(e) => setLinkedinUrl(e.target.value)}
                  className="h-9 rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm font-normal text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 sm:col-span-2 dark:text-slate-300">
                <span>Portfolio / GitHub URL</span>
                <input
                  type="url"
                  maxLength={300}
                  placeholder="https://github.com/..."
                  value={portfolioUrl}
                  onChange={(e) => setPortfolioUrl(e.target.value)}
                  className="h-9 rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm font-normal text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 sm:col-span-2 dark:text-slate-300">
                <span>Skills Summary</span>
                <textarea
                  rows={2}
                  maxLength={1000}
                  placeholder="Python, SQL, Flask, HTML/CSS, JavaScript..."
                  value={skillsSummary}
                  onChange={(e) => setSkillsSummary(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-slate-50 p-2.5 text-sm font-normal text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 sm:col-span-2 dark:text-slate-300">
                <span>Career Bio / Goals</span>
                <textarea
                  rows={3}
                  maxLength={1500}
                  placeholder="Short summary of your academic background and career objectives..."
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-slate-50 p-2.5 text-sm font-normal text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </label>
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="submit"
                disabled={isSavingProfile}
                className="inline-flex h-9 items-center rounded-lg bg-blue-700 px-4 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60 dark:bg-blue-600"
              >
                {isSavingProfile ? 'Saving...' : 'Save Profile'}
              </button>
            </div>
          </form>

          <div className="space-y-5 lg:col-span-5">
            <form
              onSubmit={handleChangePassword}
              className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex items-start gap-2">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-slate-50">
                    Password Security
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Updating your password signs out other active sessions.
                  </p>
                </div>
              </div>

              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                <span>Current Password *</span>
                <input
                  type="password"
                  autoComplete="current-password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="h-9 rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm font-normal text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                <span>New Password *</span>
                <input
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  required
                  placeholder="Min 8 chars with letter & number"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="h-9 rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm font-normal text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                <span>Confirm New Password *</span>
                <input
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="h-9 rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm font-normal text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </label>
              <div className="flex justify-end pt-1">
                <button
                  type="submit"
                  disabled={isUpdatingPwd}
                  className="inline-flex h-9 items-center rounded-lg bg-blue-700 px-4 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60 dark:bg-blue-600"
                >
                  {isUpdatingPwd ? 'Updating...' : 'Update Password'}
                </button>
              </div>
            </form>

            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-3 flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-slate-50">
                    Active Sessions
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Sessions authenticated against your SQLite account.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleLogoutOthers()}
                  className="shrink-0 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  Sign Out Others
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                      <th className="py-2 pr-2 font-semibold">Device</th>
                      <th className="py-2 pr-2 font-semibold">Last Active</th>
                      <th className="py-2 pr-2 font-semibold">Status</th>
                      <th className="py-2 font-semibold">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sessions.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-4 text-center text-slate-500">
                          No sessions recorded.
                        </td>
                      </tr>
                    ) : (
                      sessions.map((sess) => (
                        <tr key={sess.id} className="border-b border-slate-100 last:border-b-0 dark:border-slate-800">
                          <td className="max-w-[140px] truncate py-2 pr-2 text-slate-800 dark:text-slate-200">
                            {sess.userAgent || 'Web Browser'}
                            {sess.isCurrent && (
                              <span className="ml-1.5 inline-block rounded bg-blue-100 px-1.5 py-0.5 text-[10px] font-bold text-blue-700 dark:bg-blue-500/20 dark:text-blue-300">
                                Current
                              </span>
                            )}
                          </td>
                          <td className="whitespace-nowrap py-2 pr-2 font-mono text-[11px] text-slate-500">
                            {formatTs(sess.lastSeenAt)}
                          </td>
                          <td className="whitespace-nowrap py-2 pr-2 text-slate-600 dark:text-slate-300">
                            {sess.revokedAt ? 'Signed Out' : sess.isActive ? 'Active' : 'Expired'}
                          </td>
                          <td className="whitespace-nowrap py-2">
                            {sess.isActive && !sess.isCurrent ? (
                              <button
                                type="button"
                                onClick={() => void handleRevokeSession(sess.id)}
                                className="rounded border border-slate-300 px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200"
                              >
                                Revoke
                              </button>
                            ) : (
                              <span className="text-slate-400">{sess.isCurrent ? 'In Use' : '—'}</span>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
