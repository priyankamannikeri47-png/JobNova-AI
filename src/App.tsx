/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import {
  Briefcase,
  Compass,
  FileSearch,
  FileText,
  LogOut,
  Mail,
  Menu,
  MessageSquare,
  Mic,
  Settings,
  Sparkles,
  UserCircle,
  X,
} from 'lucide-react';
import WelcomePage from './components/WelcomePage';
import ResumeBuilderWorkspace from './components/ResumeBuilderWorkspace';
import ResumeAnalyzerWorkspace from './components/ResumeAnalyzerWorkspace';
import CoverLetterWorkspace from './components/CoverLetterWorkspace';
import JdAnalyzerWorkspace from './components/JdAnalyzerWorkspace';
import InterviewPrepWorkspace from './components/InterviewPrepWorkspace';
import ChatWorkspace from './components/ChatWorkspace';
import AuthGate, { type AuthSessionPayload } from './components/AuthGate';
import ProfileWorkspace from './components/ProfileWorkspace';
import AdminLogin from './components/AdminLogin';
import AdminPanel from './components/AdminPanel';
import FeedbackCard from './components/FeedbackCard';
import type { AuthProfile, AuthUser, UserStats } from './db/sqliteAuth';
import {
  authFetch,
  clearLegacyDocumentLocalStorage,
  getMemoryAuthToken,
  installAuthFetchInterceptor,
  resolveApiUrl,
  setMemoryAuthToken,
} from './lib/authClient';
import {
  registerAdminUnauthorizedHandler,
  setAdminAuthToken,
} from './lib/adminAuthClient';

type ViewKey =
  | 'welcome'
  | 'chat'
  | 'resume-builder'
  | 'resume-analyzer'
  | 'cover-letter'
  | 'jd-analyzer'
  | 'interview-prep'
  | 'career-guidance'
  | 'profile'
  | 'settings';

interface ModuleConfig {
  key: Exclude<ViewKey, 'welcome' | 'chat' | 'profile' | 'settings'>;
  title: string;
  desc: string;
  capabilities: string[];
  icon: React.ComponentType<{ className?: string }>;
}

const CAREER_MODULES: ModuleConfig[] = [
  {
    key: 'resume-builder',
    title: 'Resume Builder',
    desc: 'Create a professional resume with AI assistance.',
    capabilities: [
      'Guided section-by-section resume authoring for students and graduates',
      'Impact-oriented bullet point refinement and clean formatting presets',
      'Direct export preparation for job applications',
    ],
    icon: FileText,
  },
  {
    key: 'resume-analyzer',
    title: 'Resume Analyzer',
    desc: 'Review your resume and discover improvement opportunities.',
    capabilities: [
      'Structured resume upload review against industry hiring standards',
      'Missing keyword detection and clarity improvements',
      'Actionable suggestions for stronger phrasing and measurable outcomes',
    ],
    icon: FileSearch,
  },
  {
    key: 'cover-letter',
    title: 'Cover Letter Generator',
    desc: 'Generate professional job-specific cover letters with 18 job role presets.',
    capabilities: [
      'Role-tailored opening, value proposition, and closing call to action',
      'Tone adjustment for internships, graduate schemes, and full-time applications',
      'Consistent alignment with your resume achievements',
    ],
    icon: Mail,
  },
  {
    key: 'jd-analyzer',
    title: 'Job Description Analyzer',
    desc: 'Understand job requirements with 16 predefined templates.',
    capabilities: [
      'Breakdown of required vs. preferred technical and soft skills',
      'Checklist of domain terms to highlight in your application',
      'Role readiness gap identification before you apply',
    ],
    icon: Briefcase,
  },
  {
    key: 'interview-prep',
    title: 'Interview Preparation',
    desc: 'Practice interview questions and improve your answers.',
    capabilities: [
      'Role-specific technical and behavioral question sets',
      'STAR (Situation, Task, Action, Result) answer coaching',
      'Follow-up refinement for clarity and confidence',
    ],
    icon: Mic,
  },
  {
    key: 'career-guidance',
    title: 'Career Guidance',
    desc: 'Explore career paths and professional development opportunities.',
    capabilities: [
      'Entry-level career roadmaps across engineering, product, and analytics',
      'Skill-building milestones for internships and first full-time roles',
      'Networking and application strategy guidance',
    ],
    icon: Compass,
  },
];

function JobNovaLogoMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="previewLogoGrad" x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2563EB" />
          <stop offset="100%" stopColor="#1E3A8A" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="8" fill="url(#previewLogoGrad)" />
      <path
        d="M16 6.5L18.3 12.7L24.5 15L18.3 17.3L16 23.5L13.7 17.3L7.5 15L13.7 12.7L16 6.5Z"
        fill="#FFFFFF"
      />
    </svg>
  );
}

export default function App() {
  const [activeView, setActiveView] = useState<ViewKey>('welcome');
  const [showAuthModal, setShowAuthModal] = useState<boolean>(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [aiStatusText, setAiStatusText] = useState<string>('Checking...');
  const [confirmState, setConfirmState] = useState<{
    title: string;
    message: string;
    proceedLabel: string;
    onConfirm: () => void;
  } | null>(null);
  const [theme, setTheme] = useState<'light' | 'dark'>(() =>
    localStorage.getItem('jobnova_theme') === 'dark' ? 'dark' : 'light',
  );
  const [compactChat, setCompactChat] = useState<boolean>(
    () => localStorage.getItem('jobnova_compact') === 'true',
  );

  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authProfile, setAuthProfile] = useState<AuthProfile | null>(null);
  const [authStats, setAuthStats] = useState<UserStats | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const [isAdminRoute, setIsAdminRoute] = useState<boolean>(
    () => window.location.hash === '#admin',
  );
  const [adminUser, setAdminUser] = useState<AuthUser | null>(null);
  const [adminAuthError, setAdminAuthError] = useState<string | null>(null);
  const [maintenanceBanner, setMaintenanceBanner] = useState<string>('');

  const clearClientSessionState = (message: string | null = null) => {
    setMemoryAuthToken(null);
    setAuthUser(null);
    setAuthProfile(null);
    setAuthStats(null);
    setActiveView('welcome');
    clearLegacyDocumentLocalStorage();
    setAuthError(message);
  };

  useEffect(() => {
    clearLegacyDocumentLocalStorage();
    installAuthFetchInterceptor(() => {
      clearClientSessionState('Your session expired or was signed out. Please sign in again.');
    });
    registerAdminUnauthorizedHandler(() => {
      setAdminUser(null);
      setAdminAuthError('Your administrator session expired. Please sign in again.');
    });

    const onHashChange = () => {
      setIsAdminRoute(window.location.hash === '#admin');
    };
    window.addEventListener('hashchange', onHashChange);

    globalThis
      .fetch(resolveApiUrl('/api/public-config'))
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && typeof data.maintenanceBanner === 'string') {
          setMaintenanceBanner(data.maintenanceBanner);
        }
      })
      .catch(() => {});

    return () => {
      window.removeEventListener('hashchange', onHashChange);
      registerAdminUnauthorizedHandler(null);
    };
  }, []);

  const handleAuthenticated = (payload: AuthSessionPayload) => {
    setMemoryAuthToken(payload.token);
    setAuthUser(payload.user);
    setAuthProfile(payload.profile);
    setAuthStats(payload.stats);
    setAuthError(null);
    setActiveView('chat');
  };

  const performLogout = async () => {
    const tokenToRevoke = getMemoryAuthToken();
    clearClientSessionState(null);
    if (!tokenToRevoke) return;
    try {
      await globalThis.fetch(resolveApiUrl('/api/auth/logout'), {
        method: 'POST',
        headers: { Authorization: `Bearer ${tokenToRevoke}` },
      });
    } catch {}
  };

  const requestLogout = () => {
    setConfirmState({
      title: 'Sign Out of JobNova AI',
      message:
        'Sign out of your account on this browser? Your chats, resumes, cover letters, and analyses remain safely stored in SQLite.',
      proceedLabel: 'Sign Out',
      onConfirm: () => {
        void performLogout();
      },
    });
  };

  const getInitials = (name: string) => {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return 'JN';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  };

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    localStorage.setItem('jobnova_theme', theme);
  }, [theme]);

  useEffect(() => {
    localStorage.setItem('jobnova_compact', String(compactChat));
  }, [compactChat]);

  useEffect(() => {
    authFetch('/api/health')
      .then((res) => res.json())
      .then((data) => {
        const info = data?.ai_integration;
        if (info?.configured) {
          setAiStatusText(`Connected (${info.provider}: ${info.model})`);
        } else {
          setAiStatusText(info?.status_message || 'AI not configured');
        }
      })
      .catch(() => {
        setAiStatusText('Unavailable');
      });
  }, []);

  const activeModule = CAREER_MODULES.find((m) => m.key === activeView) ?? null;

  const viewTitleMap: Record<ViewKey, string> = {
    welcome: 'Welcome to JobNova',
    chat: 'AI Career & Resume Assistant',
    'resume-builder': 'Resume Builder',
    'resume-analyzer': 'Resume Analyzer',
    'cover-letter': 'Cover Letter Generator',
    'jd-analyzer': 'Job Description Analyzer',
    'interview-prep': 'Interview Preparation',
    'career-guidance': 'Career Guidance',
    profile: 'Profile & Account',
    settings: 'Settings',
  };

  const handleBackToApp = () => {
    window.location.hash = '';
    setIsAdminRoute(false);
  };

  if (isAdminRoute) {
    if (!adminUser) {
      return (
        <AdminLogin
          externalError={adminAuthError}
          onAuthenticated={(admin) => {
            setAdminAuthError(null);
            setAdminUser(admin);
          }}
          onBackToApp={handleBackToApp}
        />
      );
    }
    return (
      <AdminPanel
        admin={adminUser}
        theme={theme}
        onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
        onLogout={(msg) => {
          setAdminAuthToken(null);
          setAdminUser(null);
          setAdminAuthError(msg || null);
        }}
        onBackToApp={handleBackToApp}
      />
    );
  }

  return (
    <div className="flex h-screen bg-slate-50 text-slate-900 dark:bg-[#0b1120] dark:text-slate-50">
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-950/45 md:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-[274px] shrink-0 flex-col gap-4 border-r border-slate-200 bg-white px-3.5 py-4 transition-[transform,visibility] duration-200 dark:border-slate-800 dark:bg-slate-900 md:visible md:static md:translate-x-0 ${
          mobileOpen ? 'visible translate-x-0' : 'invisible -translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between px-1">
          <button
            type="button"
            onClick={() => {
              setActiveView('welcome');
              setMobileOpen(false);
            }}
            className="flex items-center gap-2.5 whitespace-nowrap text-left"
          >
            <JobNovaLogoMark size={28} />
            <span className="text-[17px] font-bold tracking-tight text-slate-900 dark:text-slate-50">
              JobNova AI
            </span>
          </button>
          <button
            type="button"
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300 md:hidden"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation menu"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex flex-col gap-1 pt-2" aria-label="Workspace modules">
          <button
            type="button"
            onClick={() => {
              setActiveView('welcome');
              setMobileOpen(false);
            }}
            className={`flex w-full items-center gap-2.5 truncate rounded-lg px-3 py-2.5 text-left text-[13.5px] font-medium transition-colors ${
              activeView === 'welcome'
                ? 'bg-blue-50 font-semibold text-blue-700 dark:bg-blue-500/15 dark:text-blue-400'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-50'
            }`}
          >
            <Sparkles className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
            <span className="truncate">Welcome Page</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveView('chat');
              setMobileOpen(false);
            }}
            className={`flex w-full items-center gap-2.5 truncate rounded-lg px-3 py-2.5 text-left text-[13.5px] font-medium transition-colors ${
              activeView === 'chat'
                ? 'bg-blue-50 font-semibold text-blue-700 dark:bg-blue-500/15 dark:text-blue-400'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-50'
            }`}
          >
            <MessageSquare className="h-4 w-4 shrink-0" />
            <span className="truncate">Career &amp; Resume Assistant</span>
          </button>

          {CAREER_MODULES.map((mod) => {
            const Icon = mod.icon;
            const active = activeView === mod.key;
            return (
              <button
                key={mod.key}
                type="button"
                onClick={() => {
                  setActiveView(mod.key);
                  setMobileOpen(false);
                }}
                className={`flex w-full items-center gap-2.5 truncate rounded-lg px-3 py-2.5 text-left text-[13.5px] font-medium transition-colors ${
                  active
                    ? 'bg-blue-50 font-semibold text-blue-700 dark:bg-blue-500/15 dark:text-blue-400'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-50'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{mod.title}</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => {
              setActiveView('profile');
              setMobileOpen(false);
            }}
            className={`flex w-full items-center gap-2.5 truncate rounded-lg px-3 py-2.5 text-left text-[13.5px] font-medium transition-colors ${
              activeView === 'profile'
                ? 'bg-blue-50 font-semibold text-blue-700 dark:bg-blue-500/15 dark:text-blue-400'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-50'
            }`}
          >
            <UserCircle className="h-4 w-4 shrink-0" />
            <span className="truncate">Profile &amp; Account</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveView('settings');
              setMobileOpen(false);
            }}
            className={`flex w-full items-center gap-2.5 truncate rounded-lg px-3 py-2.5 text-left text-[13.5px] font-medium transition-colors ${
              activeView === 'settings'
                ? 'bg-blue-50 font-semibold text-blue-700 dark:bg-blue-500/15 dark:text-blue-400'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-50'
            }`}
          >
            <Settings className="h-4 w-4 shrink-0" />
            <span className="truncate">Settings</span>
          </button>
        </nav>

        <div className="mt-auto flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2 dark:border-slate-800 dark:bg-slate-950">
          <button
            type="button"
            onClick={() => {
              setActiveView('profile');
              setMobileOpen(false);
            }}
            className="flex min-w-0 flex-1 items-center gap-2 text-left"
          >
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-700 text-xs font-bold text-white">
              {authUser ? getInitials(authUser.fullName) : 'JN'}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-xs font-bold text-slate-900 dark:text-slate-100">
                {authUser ? authUser.fullName : 'Guest'}
              </span>
              <span className="block truncate text-[11px] text-slate-500 dark:text-slate-400">
                {authUser ? authUser.email : 'Sign in required'}
              </span>
            </span>
          </button>
          <button
            type="button"
            onClick={requestLogout}
            aria-label="Sign out"
            title="Sign out"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-red-50 hover:text-red-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
          >
            <LogOut className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="flex flex-col gap-1 border-t border-slate-200 pt-2.5 text-xs dark:border-slate-800">
          <div className="flex items-center justify-between px-1.5">
            <span className="text-slate-500 dark:text-slate-400">Security</span>
            <span className="font-mono font-medium text-slate-700 dark:text-slate-200">
              Auth &amp; Session Guard
            </span>
          </div>
          <div className="flex items-center justify-between px-1.5">
            <span className="text-slate-500 dark:text-slate-400">Database</span>
            <span className="font-mono font-medium text-emerald-700 dark:text-emerald-400">
              SQLite Scoped
            </span>
          </div>
        </div>
      </aside>

      {/* Main Workspace */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-3.5 dark:border-slate-800 dark:bg-slate-900 sm:gap-6 sm:px-5 md:px-7">
          <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300 md:hidden"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden whitespace-nowrap text-sm text-slate-500 dark:text-slate-400">
              <button
                type="button"
                onClick={() => setActiveView('welcome')}
                className="hidden shrink-0 hover:text-blue-700 sm:inline dark:hover:text-blue-400 transition-colors"
              >
                JobNova AI
              </button>
              <span className="hidden shrink-0 sm:inline" aria-hidden="true">/</span>
              <span className="truncate font-semibold text-slate-900 dark:text-slate-50">
                {viewTitleMap[activeView]}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {activeView === 'welcome' ? (
              <button
                type="button"
                onClick={() => {
                  if (authUser) {
                    setActiveView('chat');
                  } else {
                    setShowAuthModal(true);
                  }
                }}
                className="inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-blue-700 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 sm:min-h-[40px] sm:px-4 sm:py-2 sm:text-sm"
              >
                <MessageSquare className="h-4 w-4" />
                <span>Open Chatbot</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setActiveView('welcome')}
                className="inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 sm:min-h-[40px] sm:px-4 sm:py-2 sm:text-sm"
              >
                <Sparkles className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                <span>Welcome Page</span>
              </button>
            )}
          </div>
        </header>

        <main className="flex min-h-0 flex-1 flex-col">
          {maintenanceBanner && (
            <div
              role="status"
              className="border-b border-amber-200 bg-amber-50 px-5 py-2 text-center text-xs font-medium text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-200"
            >
              {maintenanceBanner}
            </div>
          )}

          {activeView === 'welcome' && (
            <WelcomePage
              onGetStarted={() => {
                if (authUser) {
                  setActiveView('chat');
                } else {
                  setShowAuthModal(true);
                }
              }}
              onSelectFeature={(featKey) => {
                if (authUser) {
                  setActiveView(featKey as ViewKey);
                } else {
                  setShowAuthModal(true);
                }
              }}
              isAuthenticated={!!authUser}
              userName={authUser?.fullName}
            />
          )}

          {activeView === 'chat' && (
            <ChatWorkspace
              onRequestConfirm={(title, message, proceedLabel, onConfirm) =>
                setConfirmState({ title, message, proceedLabel, onConfirm })
              }
            />
          )}

          {activeView === 'resume-builder' && (
            <ResumeBuilderWorkspace
              onRequestConfirm={(title, message, proceedLabel, onConfirm) =>
                setConfirmState({ title, message, proceedLabel, onConfirm })
              }
            />
          )}

          {activeView === 'resume-analyzer' && (
            <ResumeAnalyzerWorkspace
              onRequestConfirm={(title, message, proceedLabel, onConfirm) =>
                setConfirmState({ title, message, proceedLabel, onConfirm })
              }
            />
          )}

          {activeView === 'cover-letter' && (
            <CoverLetterWorkspace
              onRequestConfirm={(title, message, proceedLabel, onConfirm) =>
                setConfirmState({ title, message, proceedLabel, onConfirm })
              }
            />
          )}

          {activeView === 'jd-analyzer' && (
            <JdAnalyzerWorkspace
              onRequestConfirm={(title, message, proceedLabel, onConfirm) =>
                setConfirmState({ title, message, proceedLabel, onConfirm })
              }
            />
          )}

          {activeView === 'interview-prep' && (
            <InterviewPrepWorkspace
              onRequestConfirm={(title, message, proceedLabel, onConfirm) =>
                setConfirmState({ title, message, proceedLabel, onConfirm })
              }
            />
          )}

          {activeModule &&
            activeView !== 'chat' &&
            activeView !== 'resume-builder' &&
            activeView !== 'resume-analyzer' &&
            activeView !== 'cover-letter' &&
            activeView !== 'jd-analyzer' &&
            activeView !== 'interview-prep' && (
              <div className="flex-1 overflow-y-auto px-5 py-8 md:px-7">
                <div className="mx-auto max-w-[960px] rounded-xl border border-slate-200 bg-white p-7 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                  <div className="flex items-start gap-4">
                    <div className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-400">
                      <activeModule.icon className="h-6 w-6" />
                    </div>
                    <div>
                      <p className="mb-1 text-xs font-semibold text-blue-700 dark:text-blue-400">
                        AI Career Module
                      </p>
                      <h1 className="mb-1.5 text-2xl font-bold text-slate-900 dark:text-slate-50">
                        {activeModule.title}
                      </h1>
                      <p className="text-sm text-slate-600 dark:text-slate-300">{activeModule.desc}</p>
                    </div>
                  </div>

                  <hr className="my-5 border-slate-200 dark:border-slate-800" />

                  <h2 className="mb-3 text-[15px] font-bold text-slate-900 dark:text-slate-50">
                    Module Capabilities
                  </h2>
                  <ul className="mb-5 list-disc space-y-2 pl-5 text-sm text-slate-600 dark:text-slate-300">
                    {activeModule.capabilities.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>

                  <div className="flex flex-wrap gap-3">
                    <button
                      type="button"
                      onClick={() => setActiveView('chat')}
                      className="inline-flex min-h-[40px] items-center justify-center rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
                    >
                      Open Assistant Chat
                    </button>
                  </div>
                </div>
              </div>
            )}

          {activeView === 'profile' && authUser && authProfile && authStats && (
            <ProfileWorkspace
              user={authUser}
              profile={authProfile}
              stats={authStats}
              onProfileUpdated={({ user, profile, stats }) => {
                if (!getMemoryAuthToken()) return;
                setAuthUser(user);
                setAuthProfile(profile);
                setAuthStats(stats);
              }}
              onRequestLogout={requestLogout}
            />
          )}

          {activeView === 'settings' && (
            <div className="flex-1 overflow-y-auto px-5 py-8 md:px-7">
              <div className="mx-auto max-w-[960px]">
                <div className="mb-6">
                  <h1 className="mb-1.5 text-2xl font-bold text-slate-900 dark:text-slate-50">
                    Settings
                  </h1>
                  <p className="text-sm text-slate-600 dark:text-slate-300">
                    Customize workspace appearance and inspect backend connectivity.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                    <h2 className="mb-1 text-base font-bold text-slate-900 dark:text-slate-50">
                      Appearance
                    </h2>
                    <p className="mb-4 text-[13px] text-slate-500 dark:text-slate-400">
                      Choose your preferred workspace theme and layout density.
                    </p>

                    <div className="flex items-center justify-between gap-4 border-t border-slate-200 py-3.5 dark:border-slate-800">
                      <div>
                        <span className="block text-sm font-semibold text-slate-900 dark:text-slate-50">
                          Theme Mode
                        </span>
                        <span className="block text-xs text-slate-500 dark:text-slate-400">
                          Applies across the sidebar and all workspaces.
                        </span>
                      </div>
                      <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-800">
                        <button
                          type="button"
                          onClick={() => setTheme('light')}
                          className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
                            theme === 'light'
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          Light
                        </button>
                        <button
                          type="button"
                          onClick={() => setTheme('dark')}
                          className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
                            theme === 'dark'
                              ? 'bg-slate-900 text-slate-50 shadow-xs'
                              : 'text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          Dark
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                    <h2 className="mb-1 text-base font-bold text-slate-900 dark:text-slate-50">
                      System &amp; Stack Overview
                    </h2>
                    <p className="mb-4 text-[13px] text-slate-500 dark:text-slate-400">
                      Node.js / Express + SQLite backend.
                    </p>

                    <dl className="border-t border-slate-200 text-[13.5px] dark:border-slate-800">
                      <div className="flex items-center justify-between border-b border-slate-200 py-2.5 dark:border-slate-800">
                        <dt className="text-slate-500 dark:text-slate-400">Application</dt>
                        <dd className="font-mono text-xs text-slate-900 dark:text-slate-100">
                          JobNova AI
                        </dd>
                      </div>
                      <div className="flex items-center justify-between border-b border-slate-200 py-2.5 dark:border-slate-800">
                        <dt className="text-slate-500 dark:text-slate-400">Database</dt>
                        <dd className="font-mono text-xs text-slate-900 dark:text-slate-100">
                          SQLite (JobNova/database/jobnova.db)
                        </dd>
                      </div>
                      <div className="flex items-center justify-between border-b border-slate-200 py-2.5 dark:border-slate-800">
                        <dt className="text-slate-500 dark:text-slate-400">AI Integration</dt>
                        <dd className="font-mono text-xs text-slate-900 dark:text-slate-100">
                          {aiStatusText}
                        </dd>
                      </div>
                      <div className="flex items-center justify-between pt-3">
                        <dt className="text-slate-500 dark:text-slate-400">Administration</dt>
                        <dd>
                          <a
                            href="#admin"
                            className="inline-flex items-center rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
                          >
                            Open Admin Console
                          </a>
                        </dd>
                      </div>
                    </dl>
                  </div>
                </div>

                <div className="mt-4">
                  <FeedbackCard />
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {confirmState && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
        >
          <div className="w-full max-w-[420px] rounded-xl border border-slate-200 bg-white p-5 shadow-lg dark:border-slate-800 dark:bg-slate-900">
            <h2 className="mb-2 text-lg font-bold text-slate-900 dark:text-slate-50">
              {confirmState.title}
            </h2>
            <p className="mb-5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {confirmState.message}
            </p>
            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmState(null)}
                className="inline-flex min-h-[38px] items-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  confirmState.onConfirm();
                  setConfirmState(null);
                }}
                className="inline-flex min-h-[38px] items-center rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700"
              >
                {confirmState.proceedLabel}
              </button>
            </div>
          </div>
        </div>
      )}
      {(!authUser && (showAuthModal || activeView !== 'welcome')) && (
        <AuthGate
          externalError={authError}
          onAuthenticated={(payload) => {
            handleAuthenticated(payload);
            setShowAuthModal(false);
          }}
          onClose={activeView === 'welcome' ? () => setShowAuthModal(false) : undefined}
        />
      )}
    </div>
  );
}
