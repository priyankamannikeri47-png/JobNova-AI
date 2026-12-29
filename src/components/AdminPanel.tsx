import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  BarChart3,
  ClipboardList,
  Database,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareText,
  Moon,
  RefreshCw,
  Search,
  Settings2,
  Shield,
  Sun,
  Users,
  X,
} from 'lucide-react';
import type { AuthUser } from '../db/sqliteAuth';
import { adminFetch, setAdminAuthToken } from '../lib/adminAuthClient';
import {
  BarTrendChart,
  HorizontalBarChart,
  RatingDistributionChart,
  type TrendPoint,
} from './AdminCharts';

type AdminTab =
  | 'overview'
  | 'users'
  | 'ai-usage'
  | 'feedback'
  | 'reports'
  | 'settings'
  | 'audit';

interface AdminPanelProps {
  admin: AuthUser;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onLogout: (message?: string) => void;
  onBackToApp: () => void;
}

interface DashboardData {
  kpis: {
    totalUsers: number;
    activeUsers: number;
    activeLast7Days: number;
    totalAdmins: number;
    totalConversations: number;
    totalMessages: number;
    resumeBuilderCount: number;
    resumeAnalyzerCount: number;
    coverLetterCount: number;
    interviewPrepCount: number;
    jdAnalysisCount: number;
    openFeedbackCount: number;
    aiRequests7d: number;
    aiErrors7d: number;
  };
  featureUsage: Array<{ key: string; label: string; count: number }>;
  registrationTrend: TrendPoint[];
  conversationTrend: TrendPoint[];
  recentUsers: Array<{
    id: number;
    email: string;
    fullName: string;
    role: 'user' | 'admin';
    isActive: boolean;
    createdAt: string;
    lastLoginAt: string | null;
  }>;
}

interface AdminUserRow {
  id: number;
  email: string;
  fullName: string;
  role: 'user' | 'admin';
  isActive: boolean;
  createdAt: string;
  lastLoginAt: string | null;
  activeSessions: number;
  activityTotal: number;
  counts: {
    conversations: number;
    resumes: number;
    coverLetters: number;
    resumeAnalyses: number;
    jdAnalyses: number;
    interviewSessions: number;
  };
}

interface AiUsageData {
  range: string;
  aiConfigured: boolean;
  activeModel: string;
  summary: {
    total: number;
    successes: number;
    errors: number;
    errorRate: number;
    avgLatencyMs: number;
  };
  byFeature: Array<{ feature: string; total: number; errors: number; avgLatencyMs: number }>;
  trend: TrendPoint[];
  logs: Array<{
    id: number;
    feature: string;
    model: string;
    status: 'success' | 'error';
    httpStatus: number;
    errorCode: string;
    latencyMs: number;
    userEmail: string;
    createdAt: string;
  }>;
}

interface FeedbackItem {
  id: number;
  category: string;
  rating: number;
  subject: string;
  message: string;
  status: 'open' | 'reviewed' | 'resolved';
  adminNote: string;
  userEmail: string;
  userName: string;
  createdAt: string;
  updatedAt: string;
}

interface FeedbackData {
  summary: {
    total: number;
    avgRating: number;
    ratingDistribution: Array<{ rating: number; count: number }>;
  };
  items: FeedbackItem[];
}

interface ReportsData {
  period: 'daily' | 'weekly' | 'monthly';
  rows: Array<{
    bucket: string;
    registrations: number;
    conversations: number;
    resumes: number;
    resumeAnalyses: number;
    coverLetters: number;
    interviews: number;
    jdAnalyses: number;
  }>;
  totals: {
    registrations: number;
    conversations: number;
    resumes: number;
    resumeAnalyses: number;
    coverLetters: number;
    interviews: number;
    jdAnalyses: number;
  };
}

interface SettingsData {
  system: {
    environment: string;
    nodeVersion: string;
    uptimeSeconds: number;
    database: {
      connected: boolean;
      engine: string;
      journalMode: string;
      integrity: string;
      sizeBytes: number;
    };
    ai: {
      configured: boolean;
      provider: string;
      model: string;
      retryEnabled: boolean;
    };
    envAdminConfigured: boolean;
  };
  settings: {
    allow_registrations: boolean;
    maintenance_banner: string;
    support_email: string;
    max_upload_mb: number;
    ai_retry_enabled: boolean;
  };
}

interface AuditLogRow {
  id: number;
  action: string;
  targetType: string;
  targetId: string;
  details: Record<string, unknown>;
  adminEmail: string;
  adminName: string;
  createdAt: string;
}

const FEATURE_LABELS: Record<string, string> = {
  chat: 'AI Chatbot',
  resume_builder: 'Resume Builder',
  resume_analyzer: 'Resume Analyzer',
  cover_letter: 'Cover Letters',
  jd_analyzer: 'JD Analyzer',
  interview_prep: 'Interview Prep',
};

const NAV_ITEMS: Array<{ key: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { key: 'overview', label: 'Overview', icon: LayoutDashboard },
  { key: 'users', label: 'User Management', icon: Users },
  { key: 'ai-usage', label: 'AI Usage', icon: Activity },
  { key: 'feedback', label: 'Feedback', icon: MessageSquareText },
  { key: 'reports', label: 'Reports & Analytics', icon: BarChart3 },
  { key: 'settings', label: 'System & Settings', icon: Settings2 },
  { key: 'audit', label: 'Activity Logs', icon: ClipboardList },
];

function formatDateTime(raw: string | null | undefined): string {
  if (!raw) return '—';
  return raw.replace('T', ' ').slice(0, 16);
}

function formatBytes(bytes: number): string {
  if (!bytes) return '0 KB';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatUptime(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m ${seconds % 60}s`;
}

export default function AdminPanel({
  admin,
  theme,
  onToggleTheme,
  onLogout,
  onBackToApp,
}: AdminPanelProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [bannerMsg, setBannerMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [loading, setLoading] = useState(false);

  const [dashboard, setDashboard] = useState<DashboardData | null>(null);

  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState<'all' | 'user' | 'admin'>('all');
  const [userStatusFilter, setUserStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [userPage, setUserPage] = useState(1);
  const [userPagination, setUserPagination] = useState({ page: 1, total: 0, totalPages: 1 });
  const [confirmAction, setConfirmAction] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    danger?: boolean;
    onConfirm: () => Promise<void>;
  } | null>(null);

  const [aiUsage, setAiUsage] = useState<AiUsageData | null>(null);
  const [aiRange, setAiRange] = useState<'7d' | '14d' | '30d'>('14d');
  const [aiFeatureFilter, setAiFeatureFilter] = useState('all');
  const [aiStatusFilter, setAiStatusFilter] = useState('all');

  const [feedbackData, setFeedbackData] = useState<FeedbackData | null>(null);
  const [fbStatusFilter, setFbStatusFilter] = useState('all');
  const [fbCategoryFilter, setFbCategoryFilter] = useState('all');
  const [fbSearch, setFbSearch] = useState('');
  const [editingFbId, setEditingFbId] = useState<number | null>(null);
  const [editingFbStatus, setEditingFbStatus] = useState<'open' | 'reviewed' | 'resolved'>('open');
  const [editingFbNote, setEditingFbNote] = useState('');

  const [reportPeriod, setReportPeriod] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const [reports, setReports] = useState<ReportsData | null>(null);

  const [settingsData, setSettingsData] = useState<SettingsData | null>(null);
  const [draftSettings, setDraftSettings] = useState<SettingsData['settings'] | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);

  const [auditLogs, setAuditLogs] = useState<AuditLogRow[]>([]);
  const [auditFilter, setAuditFilter] = useState('');

  const showNotice = useCallback((type: 'ok' | 'err', text: string) => {
    setBannerMsg({ type, text });
  }, []);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminFetch('/api/admin/dashboard');
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showNotice('err', data.error || 'Failed to load dashboard overview.');
        return;
      }
      setDashboard(data as DashboardData);
    } catch {
      showNotice('err', 'Network error loading dashboard overview.');
    } finally {
      setLoading(false);
    }
  }, [showNotice]);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(userPage),
        pageSize: '20',
        role: userRoleFilter,
        status: userStatusFilter,
      });
      if (userSearch.trim()) params.set('q', userSearch.trim());
      const res = await adminFetch(`/api/admin/users?${params.toString()}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showNotice('err', data.error || 'Failed to load users.');
        return;
      }
      setUsers(Array.isArray(data.users) ? data.users : []);
      if (data.pagination) setUserPagination(data.pagination);
    } catch {
      showNotice('err', 'Network error loading users.');
    } finally {
      setLoading(false);
    }
  }, [userPage, userRoleFilter, userStatusFilter, userSearch, showNotice]);

  const loadAiUsage = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        range: aiRange,
        feature: aiFeatureFilter,
        status: aiStatusFilter,
      });
      const res = await adminFetch(`/api/admin/ai-usage?${params.toString()}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showNotice('err', data.error || 'Failed to load AI usage metrics.');
        return;
      }
      setAiUsage(data as AiUsageData);
    } catch {
      showNotice('err', 'Network error loading AI usage metrics.');
    } finally {
      setLoading(false);
    }
  }, [aiRange, aiFeatureFilter, aiStatusFilter, showNotice]);

  const loadFeedback = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        status: fbStatusFilter,
        category: fbCategoryFilter,
      });
      if (fbSearch.trim()) params.set('q', fbSearch.trim());
      const res = await adminFetch(`/api/admin/feedback?${params.toString()}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showNotice('err', data.error || 'Failed to load feedback.');
        return;
      }
      setFeedbackData(data as FeedbackData);
    } catch {
      showNotice('err', 'Network error loading feedback.');
    } finally {
      setLoading(false);
    }
  }, [fbStatusFilter, fbCategoryFilter, fbSearch, showNotice]);

  const loadReports = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminFetch(`/api/admin/reports?period=${reportPeriod}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showNotice('err', data.error || 'Failed to load usage reports.');
        return;
      }
      setReports(data as ReportsData);
    } catch {
      showNotice('err', 'Network error loading usage reports.');
    } finally {
      setLoading(false);
    }
  }, [reportPeriod, showNotice]);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminFetch('/api/admin/settings');
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showNotice('err', data.error || 'Failed to load system settings.');
        return;
      }
      const typed = data as SettingsData;
      setSettingsData(typed);
      setDraftSettings({ ...typed.settings });
    } catch {
      showNotice('err', 'Network error loading system settings.');
    } finally {
      setLoading(false);
    }
  }, [showNotice]);

  const loadAuditLogs = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ limit: '80' });
      if (auditFilter.trim()) params.set('action', auditFilter.trim());
      const res = await adminFetch(`/api/admin/audit-logs?${params.toString()}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showNotice('err', data.error || 'Failed to load activity logs.');
        return;
      }
      setAuditLogs(Array.isArray(data.logs) ? data.logs : []);
    } catch {
      showNotice('err', 'Network error loading activity logs.');
    } finally {
      setLoading(false);
    }
  }, [auditFilter, showNotice]);

  useEffect(() => {
    setBannerMsg(null);
    if (activeTab === 'overview') void loadDashboard();
    if (activeTab === 'users') void loadUsers();
    if (activeTab === 'ai-usage') void loadAiUsage();
    if (activeTab === 'feedback') void loadFeedback();
    if (activeTab === 'reports') void loadReports();
    if (activeTab === 'settings') void loadSettings();
    if (activeTab === 'audit') void loadAuditLogs();
  }, [
    activeTab,
    loadDashboard,
    loadUsers,
    loadAiUsage,
    loadFeedback,
    loadReports,
    loadSettings,
    loadAuditLogs,
  ]);

  const handleRefreshCurrent = () => {
    setBannerMsg(null);
    if (activeTab === 'overview') void loadDashboard();
    if (activeTab === 'users') void loadUsers();
    if (activeTab === 'ai-usage') void loadAiUsage();
    if (activeTab === 'feedback') void loadFeedback();
    if (activeTab === 'reports') void loadReports();
    if (activeTab === 'settings') void loadSettings();
    if (activeTab === 'audit') void loadAuditLogs();
  };

  const handleAdminLogout = async () => {
    try {
      await adminFetch('/api/admin/auth/logout', { method: 'POST' });
    } catch {
      // Clear local admin session regardless
    }
    setAdminAuthToken(null);
    onLogout();
  };

  const executeStatusToggle = (u: AdminUserRow) => {
    const nextActive = !u.isActive;
    setConfirmAction({
      title: nextActive ? 'Activate Account' : 'Deactivate Account',
      message: nextActive
        ? `Restore access for ${u.email}? They will be able to sign in again.`
        : `Deactivate ${u.email}? All active sessions for this user will be immediately revoked.`,
      confirmLabel: nextActive ? 'Activate' : 'Deactivate',
      danger: !nextActive,
      onConfirm: async () => {
        const res = await adminFetch(`/api/admin/users/${u.id}/status`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ isActive: nextActive }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          showNotice('err', data.error || 'Could not update user status.');
          return;
        }
        showNotice('ok', `${u.email} is now ${nextActive ? 'active' : 'inactive'}.`);
        await loadUsers();
      },
    });
  };

  const executeRoleChange = (u: AdminUserRow) => {
    const nextRole = u.role === 'admin' ? 'user' : 'admin';
    setConfirmAction({
      title: nextRole === 'admin' ? 'Grant Admin Role' : 'Revoke Admin Role',
      message:
        nextRole === 'admin'
          ? `Promote ${u.email} to administrator? They will gain access to this Admin Console.`
          : `Demote ${u.email} to standard user? Any active admin sessions for this account will be revoked immediately.`,
      confirmLabel: nextRole === 'admin' ? 'Promote to Admin' : 'Demote to User',
      danger: nextRole === 'user',
      onConfirm: async () => {
        const res = await adminFetch(`/api/admin/users/${u.id}/role`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ role: nextRole }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          showNotice('err', data.error || 'Could not update user role.');
          return;
        }
        showNotice('ok', `${u.email} role updated to ${nextRole}.`);
        await loadUsers();
      },
    });
  };

  const saveFeedbackUpdate = async (id: number) => {
    const res = await adminFetch(`/api/admin/feedback/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        status: editingFbStatus,
        adminNote: editingFbNote.trim(),
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      showNotice('err', data.error || 'Failed to update feedback.');
      return;
    }
    setEditingFbId(null);
    showNotice('ok', 'Feedback entry updated.');
    await loadFeedback();
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftSettings) return;
    setSavingSettings(true);
    setBannerMsg(null);
    try {
      const res = await adminFetch('/api/admin/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(draftSettings),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showNotice('err', data.error || 'Failed to save settings.');
        return;
      }
      setDraftSettings(data.settings);
      setSettingsData((prev) => (prev ? { ...prev, settings: data.settings } : prev));
      showNotice('ok', 'Application settings saved.');
    } catch {
      showNotice('err', 'Network error saving settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const activeTitle = NAV_ITEMS.find((n) => n.key === activeTab)?.label || 'Overview';

  return (
    <div className="flex min-h-screen w-full bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 md:h-screen md:overflow-hidden">
      {mobileNavOpen && (
        <button
          type="button"
          aria-label="Close navigation menu"
          onClick={() => setMobileNavOpen(false)}
          className="fixed inset-0 z-30 bg-slate-950/50 md:hidden"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-[252px] shrink-0 flex-col border-r border-slate-200 bg-white transition-transform duration-200 dark:border-slate-800 dark:bg-slate-900 md:static md:visible md:translate-x-0 ${
          mobileNavOpen ? 'visible translate-x-0' : 'invisible -translate-x-full'
        }`}
      >
        <div className="flex h-14 items-center justify-between border-b border-slate-200 px-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-white dark:bg-blue-600">
              <Shield className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <div className="truncate text-sm font-bold leading-tight text-slate-900 dark:text-slate-50">
                JobNova Admin
              </div>
              <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                Operations Console
              </div>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close menu"
            onClick={() => setMobileNavOpen(false)}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 md:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav aria-label="Admin sections" className="flex flex-1 flex-col gap-1 overflow-y-auto p-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  setActiveTab(item.key);
                  setMobileNavOpen(false);
                }}
                className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13px] font-medium transition-colors ${
                  active
                    ? 'bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-50'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-3 dark:border-slate-800">
          <div className="mb-2.5 px-2">
            <div className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
              {admin.fullName}
            </div>
            <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
              {admin.email}
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <button
              type="button"
              onClick={onBackToApp}
              className="flex w-full items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to JobNova App
            </button>
            <button
              type="button"
              onClick={handleAdminLogout}
              className="flex w-full items-center gap-2 rounded-lg border border-red-200 bg-white px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 dark:border-red-900/60 dark:bg-slate-900 dark:text-red-300 dark:hover:bg-red-950/40"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out Admin
            </button>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 dark:border-slate-800 dark:bg-slate-900 md:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              aria-label="Open menu"
              onClick={() => setMobileNavOpen(true)}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 md:hidden"
            >
              <Menu className="h-4.5 w-4.5" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-base font-bold text-slate-900 dark:text-slate-50">
                {activeTitle}
              </h1>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={handleRefreshCurrent}
              disabled={loading}
              aria-label="Refresh current view"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label="Toggle color theme"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </header>

        <main className="min-w-0 flex-1 overflow-y-auto p-4 md:p-6">
          <div className="mx-auto flex w-full max-w-[1220px] flex-col gap-5">
            {bannerMsg && (
              <div
                role={bannerMsg.type === 'err' ? 'alert' : 'status'}
                className={`flex items-center justify-between gap-3 rounded-lg border px-4 py-2.5 text-xs font-medium ${
                  bannerMsg.type === 'err'
                    ? 'border-red-200 bg-red-50 text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200'
                    : 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200'
                }`}
              >
                <span>{bannerMsg.text}</span>
                <button
                  type="button"
                  onClick={() => setBannerMsg(null)}
                  className="shrink-0 opacity-75 hover:opacity-100"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {activeTab === 'overview' && (
              <>
                <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
                  {[
                    {
                      label: 'Registered Users',
                      value: dashboard?.kpis.totalUsers ?? 0,
                      sub: `${dashboard?.kpis.activeUsers ?? 0} active · ${dashboard?.kpis.totalAdmins ?? 0} admin`,
                    },
                    {
                      label: 'Active Users (7d)',
                      value: dashboard?.kpis.activeLast7Days ?? 0,
                      sub: `${dashboard?.kpis.openFeedbackCount ?? 0} open feedback`,
                    },
                    {
                      label: 'Chatbot Conversations',
                      value: dashboard?.kpis.totalConversations ?? 0,
                      sub: `${dashboard?.kpis.totalMessages ?? 0} total messages`,
                    },
                    {
                      label: 'Resume Builder',
                      value: dashboard?.kpis.resumeBuilderCount ?? 0,
                      sub: 'Saved resumes',
                    },
                    {
                      label: 'Resume Analyzer',
                      value: dashboard?.kpis.resumeAnalyzerCount ?? 0,
                      sub: 'Uploaded analyses',
                    },
                    {
                      label: 'Cover Letters',
                      value: dashboard?.kpis.coverLetterCount ?? 0,
                      sub: 'Generated letters',
                    },
                    {
                      label: 'Interview Prep',
                      value: dashboard?.kpis.interviewPrepCount ?? 0,
                      sub: 'Practice sessions',
                    },
                    {
                      label: 'JD Analysis',
                      value: dashboard?.kpis.jdAnalysisCount ?? 0,
                      sub: 'Job descriptions analyzed',
                    },
                  ].map((kpi) => (
                    <div
                      key={kpi.label}
                      className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
                    >
                      <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        {kpi.label}
                      </div>
                      <div className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-50">
                        {kpi.value.toLocaleString()}
                      </div>
                      <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                        {kpi.sub}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                    <h2 className="mb-1 text-sm font-bold text-slate-900 dark:text-slate-50">
                      Conversations (Last 14 Days)
                    </h2>
                    <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
                      Daily new chatbot sessions recorded in SQLite.
                    </p>
                    <BarTrendChart
                      data={dashboard?.conversationTrend || []}
                      ariaLabel="Conversations last 14 days"
                    />
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                    <h2 className="mb-1 text-sm font-bold text-slate-900 dark:text-slate-50">
                      Feature Usage Breakdown
                    </h2>
                    <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
                      Cumulative records across all JobNova career tools.
                    </p>
                    <HorizontalBarChart
                      items={(dashboard?.featureUsage || []).map((f) => ({
                        label: f.label,
                        value: f.count,
                      }))}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                    <h2 className="mb-1 text-sm font-bold text-slate-900 dark:text-slate-50">
                      Registrations (Last 14 Days)
                    </h2>
                    <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
                      New accounts created per day.
                    </p>
                    <BarTrendChart
                      data={dashboard?.registrationTrend || []}
                      colorClass="fill-emerald-600 dark:fill-emerald-500"
                      ariaLabel="Registrations last 14 days"
                    />
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <div>
                        <h2 className="text-sm font-bold text-slate-900 dark:text-slate-50">
                          Recent Accounts
                        </h2>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Latest 5 registered users (no credentials exposed).
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab('users')}
                        className="text-xs font-semibold text-blue-700 hover:underline dark:text-blue-400"
                      >
                        View all
                      </button>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[380px] text-left text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                            <th className="pb-2 font-semibold">User</th>
                            <th className="pb-2 font-semibold">Role</th>
                            <th className="pb-2 font-semibold">Status</th>
                            <th className="pb-2 text-right font-semibold">Joined</th>
                          </tr>
                        </thead>
                        <tbody>
                          {(dashboard?.recentUsers || []).map((u) => (
                            <tr
                              key={u.id}
                              className="border-b border-slate-100 last:border-0 dark:border-slate-800/70"
                            >
                              <td className="py-2.5 pr-2">
                                <div className="font-semibold text-slate-900 dark:text-slate-100">
                                  {u.fullName}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                  {u.email}
                                </div>
                              </td>
                              <td className="py-2.5 pr-2 capitalize">{u.role}</td>
                              <td className="py-2.5 pr-2">
                                <span
                                  className={
                                    u.isActive
                                      ? 'font-medium text-emerald-700 dark:text-emerald-400'
                                      : 'font-medium text-red-700 dark:text-red-400'
                                  }
                                >
                                  {u.isActive ? 'Active' : 'Inactive'}
                                </span>
                              </td>
                              <td className="py-2.5 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
                                {u.createdAt.slice(0, 10)}
                              </td>
                            </tr>
                          ))}
                          {(!dashboard || dashboard.recentUsers.length === 0) && (
                            <tr>
                              <td colSpan={4} className="py-6 text-center text-slate-400">
                                No users found.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              </>
            )}

            {activeTab === 'users' && (
              <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      setUserPage(1);
                      void loadUsers();
                    }}
                    className="relative flex-1 md:max-w-sm"
                  >
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="search"
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      placeholder="Search name or email..."
                      className="h-9 w-full rounded-lg border border-slate-300 bg-slate-50 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </form>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label="Filter by role"
                      value={userRoleFilter}
                      onChange={(e) => {
                        setUserRoleFilter(e.target.value as 'all' | 'user' | 'admin');
                        setUserPage(1);
                      }}
                      className="h-9 rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    >
                      <option value="all">All roles</option>
                      <option value="user">Users</option>
                      <option value="admin">Admins</option>
                    </select>
                    <select
                      aria-label="Filter by status"
                      value={userStatusFilter}
                      onChange={(e) => {
                        setUserStatusFilter(e.target.value as 'all' | 'active' | 'inactive');
                        setUserPage(1);
                      }}
                      className="h-9 rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    >
                      <option value="all">All statuses</option>
                      <option value="active">Active</option>
                      <option value="inactive">Inactive</option>
                    </select>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full min-w-[780px] text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                        <th className="pb-2.5 pr-3 font-semibold">User</th>
                        <th className="pb-2.5 pr-3 font-semibold">Role</th>
                        <th className="pb-2.5 pr-3 font-semibold">Status</th>
                        <th className="pb-2.5 pr-3 font-semibold">Created</th>
                        <th className="pb-2.5 pr-3 font-semibold">Last Login</th>
                        <th className="pb-2.5 pr-3 text-right font-semibold">Records</th>
                        <th className="pb-2.5 text-right font-semibold">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {users.map((u) => {
                        const isSelf = u.id === admin.id;
                        return (
                          <tr
                            key={u.id}
                            className="border-b border-slate-100 last:border-0 dark:border-slate-800/70"
                          >
                            <td className="py-3 pr-3">
                              <div className="font-semibold text-slate-900 dark:text-slate-100">
                                {u.fullName} {isSelf ? '(You)' : ''}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                {u.email}
                              </div>
                            </td>
                            <td className="py-3 pr-3">
                              <span
                                className={
                                  u.role === 'admin'
                                    ? 'font-semibold text-blue-700 dark:text-blue-400'
                                    : 'text-slate-600 dark:text-slate-300'
                                }
                              >
                                {u.role === 'admin' ? 'Admin' : 'User'}
                              </span>
                            </td>
                            <td className="py-3 pr-3">
                              <span
                                className={
                                  u.isActive
                                    ? 'font-medium text-emerald-700 dark:text-emerald-400'
                                    : 'font-medium text-red-700 dark:text-red-400'
                                }
                              >
                                {u.isActive ? 'Active' : 'Inactive'}
                              </span>
                              <div className="font-mono text-[10px] tabular-nums text-slate-400">
                                {u.activeSessions} session{u.activeSessions === 1 ? '' : 's'}
                              </div>
                            </td>
                            <td className="py-3 pr-3 font-mono tabular-nums text-slate-600 dark:text-slate-400">
                              {formatDateTime(u.createdAt)}
                            </td>
                            <td className="py-3 pr-3 font-mono tabular-nums text-slate-600 dark:text-slate-400">
                              {formatDateTime(u.lastLoginAt)}
                            </td>
                            <td className="py-3 pr-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                              {u.activityTotal}
                            </td>
                            <td className="py-3 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={isSelf && u.role === 'admin'}
                                  onClick={() => executeRoleChange(u)}
                                  className="rounded-md border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                                >
                                  {u.role === 'admin' ? 'Make User' : 'Make Admin'}
                                </button>
                                <button
                                  type="button"
                                  disabled={isSelf && u.isActive}
                                  onClick={() => executeStatusToggle(u)}
                                  className={`rounded-md border px-2 py-1 text-[11px] font-semibold disabled:cursor-not-allowed disabled:opacity-40 ${
                                    u.isActive
                                      ? 'border-red-200 text-red-700 hover:bg-red-50 dark:border-red-900/60 dark:text-red-300 dark:hover:bg-red-950/40'
                                      : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-900/60 dark:text-emerald-300 dark:hover:bg-emerald-950/40'
                                  }`}
                                >
                                  {u.isActive ? 'Deactivate' : 'Activate'}
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                      {users.length === 0 && (
                        <tr>
                          <td colSpan={7} className="py-8 text-center text-slate-400">
                            No accounts match your filter criteria.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-slate-200 pt-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <span className="font-mono tabular-nums">
                    Showing {users.length} of {userPagination.total} user{userPagination.total === 1 ? '' : 's'}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={userPage <= 1}
                      onClick={() => setUserPage((p) => Math.max(1, p - 1))}
                      className="rounded-md border border-slate-200 px-2.5 py-1 font-semibold disabled:opacity-40 dark:border-slate-700"
                    >
                      Prev
                    </button>
                    <span className="font-mono tabular-nums">
                      {userPage} / {userPagination.totalPages}
                    </span>
                    <button
                      type="button"
                      disabled={userPage >= userPagination.totalPages}
                      onClick={() => setUserPage((p) => p + 1)}
                      className="rounded-md border border-slate-200 px-2.5 py-1 font-semibold disabled:opacity-40 dark:border-slate-700"
                    >
                      Next
                    </button>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'ai-usage' && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs text-slate-600 dark:text-slate-400">
                    Active model:{' '}
                    <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                      {aiUsage?.activeModel || '—'}
                    </span>
                    {' · '}
                    <span
                      className={
                        aiUsage?.aiConfigured
                          ? 'font-medium text-emerald-700 dark:text-emerald-400'
                          : 'font-medium text-amber-700 dark:text-amber-400'
                      }
                    >
                      {aiUsage?.aiConfigured ? 'API Key Configured' : 'API Key Not Configured'}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label="Date range"
                      value={aiRange}
                      onChange={(e) => setAiRange(e.target.value as '7d' | '14d' | '30d')}
                      className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                    >
                      <option value="7d">Last 7 days</option>
                      <option value="14d">Last 14 days</option>
                      <option value="30d">Last 30 days</option>
                    </select>
                    <select
                      aria-label="Filter by feature"
                      value={aiFeatureFilter}
                      onChange={(e) => setAiFeatureFilter(e.target.value)}
                      className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                    >
                      <option value="all">All features</option>
                      {Object.entries(FEATURE_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="Filter by outcome"
                      value={aiStatusFilter}
                      onChange={(e) => setAiStatusFilter(e.target.value)}
                      className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                    >
                      <option value="all">All outcomes</option>
                      <option value="success">Success</option>
                      <option value="error">Errors</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
                  {[
                    { label: 'Total AI Requests', value: String(aiUsage?.summary.total ?? 0) },
                    { label: 'Successful', value: String(aiUsage?.summary.successes ?? 0) },
                    {
                      label: 'Errors / Error Rate',
                      value: `${aiUsage?.summary.errors ?? 0} (${aiUsage?.summary.errorRate ?? 0}%)`,
                    },
                    {
                      label: 'Avg Latency',
                      value: `${aiUsage?.summary.avgLatencyMs ?? 0} ms`,
                    },
                  ].map((s) => (
                    <div
                      key={s.label}
                      className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
                    >
                      <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        {s.label}
                      </div>
                      <div className="mt-1.5 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-slate-50">
                        {s.value}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                    <h2 className="mb-1 text-sm font-bold text-slate-900 dark:text-slate-50">
                      AI Request Volume
                    </h2>
                    <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
                      Metadata only — no prompts, documents, or keys are logged.
                    </p>
                    <BarTrendChart
                      data={aiUsage?.trend || []}
                      emptyText="AI usage events will appear here as users interact with career tools."
                      ariaLabel="AI usage trend chart"
                    />
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                    <h2 className="mb-1 text-sm font-bold text-slate-900 dark:text-slate-50">
                      Usage by AI Feature
                    </h2>
                    <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
                      Request count and error rate per endpoint.
                    </p>
                    <HorizontalBarChart
                      items={(aiUsage?.byFeature || []).map((f) => ({
                        label: FEATURE_LABELS[f.feature] || f.feature,
                        value: f.total,
                        sublabel: `${f.errors} err · ${f.avgLatencyMs}ms`,
                      }))}
                      emptyText="No AI feature calls recorded in this window."
                    />
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                  <h2 className="mb-3 text-sm font-bold text-slate-900 dark:text-slate-50">
                    Recent AI Request Metadata
                  </h2>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[700px] text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                          <th className="pb-2 pr-3 font-semibold">Timestamp</th>
                          <th className="pb-2 pr-3 font-semibold">Feature</th>
                          <th className="pb-2 pr-3 font-semibold">User</th>
                          <th className="pb-2 pr-3 font-semibold">Outcome</th>
                          <th className="pb-2 pr-3 text-right font-semibold">HTTP</th>
                          <th className="pb-2 text-right font-semibold">Latency</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(aiUsage?.logs || []).map((log) => (
                          <tr
                            key={log.id}
                            className="border-b border-slate-100 last:border-0 dark:border-slate-800/70"
                          >
                            <td className="py-2.5 pr-3 font-mono tabular-nums text-slate-500 dark:text-slate-400">
                              {formatDateTime(log.createdAt)}
                            </td>
                            <td className="py-2.5 pr-3 font-medium">
                              {FEATURE_LABELS[log.feature] || log.feature}
                            </td>
                            <td className="py-2.5 pr-3 text-slate-600 dark:text-slate-300">
                              {log.userEmail}
                            </td>
                            <td className="py-2.5 pr-3">
                              <span
                                className={
                                  log.status === 'success'
                                    ? 'font-medium text-emerald-700 dark:text-emerald-400'
                                    : 'font-medium text-red-700 dark:text-red-400'
                                }
                              >
                                {log.status === 'success' ? 'Success' : log.errorCode || 'Error'}
                              </span>
                            </td>
                            <td className="py-2.5 pr-3 text-right font-mono tabular-nums">
                              {log.httpStatus}
                            </td>
                            <td className="py-2.5 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
                              {log.latencyMs} ms
                            </td>
                          </tr>
                        ))}
                        {(!aiUsage || aiUsage.logs.length === 0) && (
                          <tr>
                            <td colSpan={6} className="py-8 text-center text-slate-400">
                              No AI requests recorded for the selected filters.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}

            {activeTab === 'feedback' && (
              <>
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                  <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                    <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      Average Rating
                    </div>
                    <div className="mt-1.5 font-mono text-3xl font-bold tabular-nums text-slate-900 dark:text-slate-50">
                      {feedbackData?.summary.avgRating
                        ? `${feedbackData.summary.avgRating} / 5`
                        : '—'}
                    </div>
                    <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      Across {feedbackData?.summary.total ?? 0} submission
                      {feedbackData?.summary.total === 1 ? '' : 's'}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 lg:col-span-2">
                    <h2 className="mb-3 text-sm font-bold text-slate-900 dark:text-slate-50">
                      Rating Distribution
                    </h2>
                    <RatingDistributionChart
                      distribution={
                        feedbackData?.summary.ratingDistribution ||
                        [1, 2, 3, 4, 5].map((rating) => ({ rating, count: 0 }))
                      }
                    />
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                  <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void loadFeedback();
                      }}
                      className="relative flex-1 md:max-w-sm"
                    >
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        type="search"
                        value={fbSearch}
                        onChange={(e) => setFbSearch(e.target.value)}
                        placeholder="Search subject, message, or email..."
                        className="h-9 w-full rounded-lg border border-slate-300 bg-slate-50 pl-9 pr-3 text-xs text-slate-900 focus:border-blue-700 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                    </form>
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        aria-label="Filter feedback status"
                        value={fbStatusFilter}
                        onChange={(e) => setFbStatusFilter(e.target.value)}
                        className="h-9 rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                      >
                        <option value="all">All statuses</option>
                        <option value="open">Open</option>
                        <option value="reviewed">Reviewed</option>
                        <option value="resolved">Resolved</option>
                      </select>
                      <select
                        aria-label="Filter feedback category"
                        value={fbCategoryFilter}
                        onChange={(e) => setFbCategoryFilter(e.target.value)}
                        className="h-9 rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                      >
                        <option value="all">All categories</option>
                        <option value="suggestion">Suggestion</option>
                        <option value="feature">Feature Request</option>
                        <option value="bug">Bug Report</option>
                        <option value="general">General</option>
                      </select>
                    </div>
                  </div>

                  <div className="flex flex-col divide-y divide-slate-200 dark:divide-slate-800">
                    {(feedbackData?.items || []).map((item) => {
                      const isEditing = editingFbId === item.id;
                      return (
                        <div key={item.id} className="py-4 first:pt-1 last:pb-1">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2 text-xs">
                                <span className="font-bold text-slate-900 dark:text-slate-100">
                                  {item.subject}
                                </span>
                                <span className="font-mono text-[11px] tabular-nums text-amber-600 dark:text-amber-400">
                                  {item.rating}/5★
                                </span>
                                <span className="capitalize text-slate-500 dark:text-slate-400">
                                  {item.category}
                                </span>
                              </div>
                              <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                                {item.message}
                              </p>
                              <div className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                                {item.userName} ({item.userEmail}) · {formatDateTime(item.createdAt)}
                              </div>
                              {!isEditing && item.adminNote && (
                                <div className="mt-2 rounded-md bg-slate-100 px-3 py-2 text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                                  <span className="font-semibold">Admin note: </span>
                                  {item.adminNote}
                                </div>
                              )}
                            </div>
                            <div className="flex shrink-0 items-center gap-2">
                              <span
                                className={`text-xs font-semibold capitalize ${
                                  item.status === 'resolved'
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : item.status === 'reviewed'
                                      ? 'text-blue-700 dark:text-blue-400'
                                      : 'text-amber-700 dark:text-amber-400'
                                }`}
                              >
                                {item.status}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  if (isEditing) {
                                    setEditingFbId(null);
                                  } else {
                                    setEditingFbId(item.id);
                                    setEditingFbStatus(item.status);
                                    setEditingFbNote(item.adminNote);
                                  }
                                }}
                                className="rounded-md border border-slate-200 px-2.5 py-1 text-[11px] font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                              >
                                {isEditing ? 'Cancel' : 'Update'}
                              </button>
                            </div>
                          </div>

                          {isEditing && (
                            <div className="mt-3 flex flex-col gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-950">
                              <div className="flex flex-wrap items-center gap-2">
                                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                                  Status
                                </label>
                                <select
                                  value={editingFbStatus}
                                  onChange={(e) =>
                                    setEditingFbStatus(
                                      e.target.value as 'open' | 'reviewed' | 'resolved',
                                    )
                                  }
                                  className="h-8 rounded-md border border-slate-300 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                                >
                                  <option value="open">Open</option>
                                  <option value="reviewed">Reviewed</option>
                                  <option value="resolved">Resolved</option>
                                </select>
                              </div>
                              <textarea
                                rows={2}
                                maxLength={1000}
                                value={editingFbNote}
                                onChange={(e) => setEditingFbNote(e.target.value)}
                                placeholder="Add an internal admin note or resolution summary..."
                                className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                              />
                              <div className="flex justify-end">
                                <button
                                  type="button"
                                  onClick={() => void saveFeedbackUpdate(item.id)}
                                  className="rounded-md bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 dark:bg-blue-600"
                                >
                                  Save Update
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                    {(!feedbackData || feedbackData.items.length === 0) && (
                      <div className="py-8 text-center text-xs text-slate-400">
                        No feedback submissions found. Users can submit feedback from Settings.
                      </div>
                    )}
                  </div>
                </div>
              </>
            )}

            {activeTab === 'reports' && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Aggregated registration and feature activity pulled directly from SQLite.
                  </p>
                  <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900">
                    {(['daily', 'weekly', 'monthly'] as const).map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setReportPeriod(p)}
                        className={`rounded-md px-3 py-1.5 text-xs font-semibold capitalize ${
                          reportPeriod === p
                            ? 'bg-blue-700 text-white dark:bg-blue-600'
                            : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                        }`}
                      >
                        {p}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4 lg:grid-cols-7">
                  {[
                    { label: 'Signups', val: reports?.totals.registrations ?? 0 },
                    { label: 'Chats', val: reports?.totals.conversations ?? 0 },
                    { label: 'Resumes', val: reports?.totals.resumes ?? 0 },
                    { label: 'Analyses', val: reports?.totals.resumeAnalyses ?? 0 },
                    { label: 'Letters', val: reports?.totals.coverLetters ?? 0 },
                    { label: 'Interviews', val: reports?.totals.interviews ?? 0 },
                    { label: 'JD Checks', val: reports?.totals.jdAnalyses ?? 0 },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900"
                    >
                      <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        {item.label}
                      </div>
                      <div className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-slate-50">
                        {item.val}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                  <h2 className="mb-3 text-sm font-bold capitalize text-slate-900 dark:text-slate-50">
                    {reportPeriod} Activity Report
                  </h2>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[680px] text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                          <th className="pb-2 pr-3 font-semibold">Period</th>
                          <th className="pb-2 pr-3 text-right font-semibold">Signups</th>
                          <th className="pb-2 pr-3 text-right font-semibold">Chats</th>
                          <th className="pb-2 pr-3 text-right font-semibold">Resumes</th>
                          <th className="pb-2 pr-3 text-right font-semibold">Analyses</th>
                          <th className="pb-2 pr-3 text-right font-semibold">Letters</th>
                          <th className="pb-2 pr-3 text-right font-semibold">Interviews</th>
                          <th className="pb-2 text-right font-semibold">JD Checks</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(reports?.rows || []).map((r) => (
                          <tr
                            key={r.bucket}
                            className="border-b border-slate-100 last:border-0 dark:border-slate-800/70"
                          >
                            <td className="py-2.5 pr-3 font-mono font-semibold tabular-nums">
                              {r.bucket}
                            </td>
                            <td className="py-2.5 pr-3 text-right font-mono tabular-nums">
                              {r.registrations}
                            </td>
                            <td className="py-2.5 pr-3 text-right font-mono tabular-nums">
                              {r.conversations}
                            </td>
                            <td className="py-2.5 pr-3 text-right font-mono tabular-nums">
                              {r.resumes}
                            </td>
                            <td className="py-2.5 pr-3 text-right font-mono tabular-nums">
                              {r.resumeAnalyses}
                            </td>
                            <td className="py-2.5 pr-3 text-right font-mono tabular-nums">
                              {r.coverLetters}
                            </td>
                            <td className="py-2.5 pr-3 text-right font-mono tabular-nums">
                              {r.interviews}
                            </td>
                            <td className="py-2.5 text-right font-mono tabular-nums">
                              {r.jdAnalyses}
                            </td>
                          </tr>
                        ))}
                        {(!reports || reports.rows.length === 0) && (
                          <tr>
                            <td colSpan={8} className="py-8 text-center text-slate-400">
                              No activity recorded in this reporting window.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}

            {activeTab === 'settings' && (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                  <div className="mb-3 flex items-center gap-2">
                    <Database className="h-4.5 w-4.5 text-blue-700 dark:text-blue-400" />
                    <h2 className="text-sm font-bold text-slate-900 dark:text-slate-50">
                      System Health &amp; Connectivity
                    </h2>
                  </div>
                  <dl className="divide-y divide-slate-200 text-xs dark:divide-slate-800">
                    <div className="flex items-center justify-between py-2.5">
                      <dt className="text-slate-500 dark:text-slate-400">Environment</dt>
                      <dd className="font-mono font-semibold">
                        {settingsData?.system.environment || '—'}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between py-2.5">
                      <dt className="text-slate-500 dark:text-slate-400">Runtime / Uptime</dt>
                      <dd className="font-mono tabular-nums">
                        {settingsData
                          ? `${settingsData.system.nodeVersion} · ${formatUptime(settingsData.system.uptimeSeconds)}`
                          : '—'}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between py-2.5">
                      <dt className="text-slate-500 dark:text-slate-400">SQLite Connection</dt>
                      <dd
                        className={`font-semibold ${
                          settingsData?.system.database.connected
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-red-700 dark:text-red-400'
                        }`}
                      >
                        {settingsData?.system.database.connected ? 'Connected' : 'Unavailable'}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between py-2.5">
                      <dt className="text-slate-500 dark:text-slate-400">Journal / Integrity</dt>
                      <dd className="font-mono">
                        {settingsData
                          ? `${settingsData.system.database.journalMode} / ${settingsData.system.database.integrity}`
                          : '—'}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between py-2.5">
                      <dt className="text-slate-500 dark:text-slate-400">Database Size</dt>
                      <dd className="font-mono tabular-nums">
                        {settingsData ? formatBytes(settingsData.system.database.sizeBytes) : '—'}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between py-2.5">
                      <dt className="text-slate-500 dark:text-slate-400">Gemini API Availability</dt>
                      <dd
                        className={`font-semibold ${
                          settingsData?.system.ai.configured
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {settingsData?.system.ai.configured
                          ? `Configured (${settingsData.system.ai.model})`
                          : 'Not Configured'}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between py-2.5">
                      <dt className="text-slate-500 dark:text-slate-400">Admin Env Credentials</dt>
                      <dd className="font-mono">
                        {settingsData?.system.envAdminConfigured ? 'Active' : 'DB-managed'}
                      </dd>
                    </div>
                  </dl>
                  <p className="mt-3 text-[11px] text-slate-500 dark:text-slate-400">
                    API keys, database paths, and password hashes are strictly server-side and never sent to the browser.
                  </p>
                </div>

                <form
                  onSubmit={handleSaveSettings}
                  className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
                >
                  <h2 className="mb-1 text-sm font-bold text-slate-900 dark:text-slate-50">
                    Application Settings
                  </h2>
                  <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
                    Manage safe operational toggles stored in SQLite.
                  </p>

                  {draftSettings && (
                    <div className="flex flex-col gap-3.5 border-t border-slate-200 pt-4 text-xs dark:border-slate-800">
                      <div className="flex items-center justify-between gap-4">
                        <div>
                          <div className="font-semibold text-slate-900 dark:text-slate-100">
                            Allow New Registrations
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            Disable to pause public user account signups.
                          </div>
                        </div>
                        <button
                          type="button"
                          aria-pressed={draftSettings.allow_registrations}
                          onClick={() =>
                            setDraftSettings((s) =>
                              s ? { ...s, allow_registrations: !s.allow_registrations } : s,
                            )
                          }
                          className={`min-w-[60px] rounded-md border px-2.5 py-1 text-xs font-semibold ${
                            draftSettings.allow_registrations
                              ? 'border-blue-700 bg-blue-700 text-white dark:border-blue-500 dark:bg-blue-600'
                              : 'border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                          }`}
                        >
                          {draftSettings.allow_registrations ? 'On' : 'Off'}
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-4">
                        <div>
                          <div className="font-semibold text-slate-900 dark:text-slate-100">
                            AI 503 Single Retry
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            Retry transient Gemini 503 once for Cover Letters and Interview Prep.
                          </div>
                        </div>
                        <button
                          type="button"
                          aria-pressed={draftSettings.ai_retry_enabled}
                          onClick={() =>
                            setDraftSettings((s) =>
                              s ? { ...s, ai_retry_enabled: !s.ai_retry_enabled } : s,
                            )
                          }
                          className={`min-w-[60px] rounded-md border px-2.5 py-1 text-xs font-semibold ${
                            draftSettings.ai_retry_enabled
                              ? 'border-blue-700 bg-blue-700 text-white dark:border-blue-500 dark:bg-blue-600'
                              : 'border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                          }`}
                        >
                          {draftSettings.ai_retry_enabled ? 'On' : 'Off'}
                        </button>
                      </div>

                      <label className="flex flex-col gap-1 font-semibold text-slate-700 dark:text-slate-300">
                        <span>Max Resume Upload Size (MB, 1–5)</span>
                        <input
                          type="number"
                          min={1}
                          max={5}
                          value={draftSettings.max_upload_mb}
                          onChange={(e) =>
                            setDraftSettings((s) =>
                              s
                                ? {
                                    ...s,
                                    max_upload_mb: Math.max(1, Math.min(5, Number(e.target.value) || 5)),
                                  }
                                : s,
                            )
                          }
                          className="h-9 rounded-lg border border-slate-300 bg-slate-50 px-3 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
                        />
                      </label>

                      <label className="flex flex-col gap-1 font-semibold text-slate-700 dark:text-slate-300">
                        <span>Support Email (Optional)</span>
                        <input
                          type="email"
                          maxLength={160}
                          value={draftSettings.support_email}
                          onChange={(e) =>
                            setDraftSettings((s) =>
                              s ? { ...s, support_email: e.target.value } : s,
                            )
                          }
                          placeholder="support@jobnova.example"
                          className="h-9 rounded-lg border border-slate-300 bg-slate-50 px-3 text-xs font-normal dark:border-slate-700 dark:bg-slate-950"
                        />
                      </label>

                      <label className="flex flex-col gap-1 font-semibold text-slate-700 dark:text-slate-300">
                        <span>Announcement / Maintenance Banner (Optional)</span>
                        <input
                          type="text"
                          maxLength={240}
                          value={draftSettings.maintenance_banner}
                          onChange={(e) =>
                            setDraftSettings((s) =>
                              s ? { ...s, maintenance_banner: e.target.value } : s,
                            )
                          }
                          placeholder="Shown at top of user workspace when non-empty"
                          className="h-9 rounded-lg border border-slate-300 bg-slate-50 px-3 text-xs font-normal dark:border-slate-700 dark:bg-slate-950"
                        />
                      </label>

                      <div className="flex justify-end pt-1">
                        <button
                          type="submit"
                          disabled={savingSettings}
                          className="inline-flex min-h-[38px] items-center rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60 dark:bg-blue-600"
                        >
                          {savingSettings ? 'Saving...' : 'Save Settings'}
                        </button>
                      </div>
                    </div>
                  )}
                </form>
              </div>
            )}

            {activeTab === 'audit' && (
              <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 dark:text-slate-50">
                      Administrator Activity Logs
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Audit trail of logins, role changes, account status updates, and setting changes.
                    </p>
                  </div>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void loadAuditLogs();
                    }}
                    className="relative w-full sm:w-64"
                  >
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="search"
                      value={auditFilter}
                      onChange={(e) => setAuditFilter(e.target.value)}
                      placeholder="Filter action (e.g. user.)"
                      className="h-9 w-full rounded-lg border border-slate-300 bg-slate-50 pl-9 pr-3 text-xs dark:border-slate-700 dark:bg-slate-950"
                    />
                  </form>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full min-w-[680px] text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                        <th className="pb-2 pr-3 font-semibold">Timestamp</th>
                        <th className="pb-2 pr-3 font-semibold">Admin</th>
                        <th className="pb-2 pr-3 font-semibold">Action</th>
                        <th className="pb-2 pr-3 font-semibold">Target</th>
                        <th className="pb-2 font-semibold">Details</th>
                      </tr>
                    </thead>
                    <tbody>
                      {auditLogs.map((log) => (
                        <tr
                          key={log.id}
                          className="border-b border-slate-100 last:border-0 dark:border-slate-800/70"
                        >
                          <td className="py-2.5 pr-3 font-mono tabular-nums text-slate-500 dark:text-slate-400">
                            {formatDateTime(log.createdAt)}
                          </td>
                          <td className="py-2.5 pr-3 text-slate-700 dark:text-slate-200">
                            {log.adminEmail}
                          </td>
                          <td className="py-2.5 pr-3 font-mono font-semibold text-blue-700 dark:text-blue-400">
                            {log.action}
                          </td>
                          <td className="py-2.5 pr-3 font-mono text-slate-600 dark:text-slate-400">
                            {log.targetType}#{log.targetId}
                          </td>
                          <td className="py-2.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                            {Object.entries(log.details)
                              .map(([k, v]) => `${k}=${String(v)}`)
                              .join(', ') || '—'}
                          </td>
                        </tr>
                      ))}
                      {auditLogs.length === 0 && (
                        <tr>
                          <td colSpan={5} className="py-8 text-center text-slate-400">
                            No activity logs recorded yet.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </main>
      </div>

      {confirmAction && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
        >
          <div className="w-full max-w-[420px] rounded-xl border border-slate-200 bg-white p-5 shadow-lg dark:border-slate-800 dark:bg-slate-900">
            <h2 className="mb-2 text-base font-bold text-slate-900 dark:text-slate-50">
              {confirmAction.title}
            </h2>
            <p className="mb-5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {confirmAction.message}
            </p>
            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="inline-flex min-h-[38px] items-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const fn = confirmAction.onConfirm;
                  setConfirmAction(null);
                  void fn();
                }}
                className={`inline-flex min-h-[38px] items-center rounded-lg px-4 py-2 text-xs font-semibold text-white ${
                  confirmAction.danger
                    ? 'bg-red-600 hover:bg-red-700'
                    : 'bg-blue-700 hover:bg-blue-800 dark:bg-blue-600'
                }`}
              >
                {confirmAction.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
