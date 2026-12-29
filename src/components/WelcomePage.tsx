/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import {
  ArrowRight,
  Briefcase,
  CheckCircle2,
  FileSearch,
  FileText,
  Mail,
  MessageSquare,
  Mic,
  Paperclip,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react';

interface WelcomePageProps {
  onGetStarted: () => void;
  onSelectFeature?: (viewKey: string) => void;
  isAuthenticated: boolean;
  userName?: string | null;
}

export function JobNovaLogoMark({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="welcomeLogoGrad" x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2563EB" />
          <stop offset="100%" stopColor="#1E3A8A" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="8" fill="url(#welcomeLogoGrad)" />
      <path
        d="M16 6.5L18.3 12.7L24.5 15L18.3 17.3L16 23.5L13.7 17.3L7.5 15L13.7 12.7L16 6.5Z"
        fill="#FFFFFF"
      />
    </svg>
  );
}

export default function WelcomePage({
  onGetStarted,
  onSelectFeature,
  isAuthenticated,
  userName,
}: WelcomePageProps) {
  const features = [
    {
      title: 'AI Career & Resume Chatbot',
      desc: 'Ask any career question or upload PDF, DOCX, TXT, and picture files directly through the chat input for instant personalized advice.',
      icon: MessageSquare,
      tag: 'Core Assistant',
      action: () => onGetStarted(),
    },
    {
      title: 'ATS Resume Analyzer',
      desc: 'Get comprehensive ATS compatibility scoring, keyword gap breakdown, and section-by-section optimization tips.',
      icon: FileSearch,
      tag: 'ATS Optimization',
      action: () => (onSelectFeature ? onSelectFeature('resume-analyzer') : onGetStarted()),
    },
    {
      title: 'AI Resume Builder',
      desc: 'Build professional, role-targeted resumes with bullet-point impact refinement and clean layout presets.',
      icon: FileText,
      tag: 'Document Creator',
      action: () => (onSelectFeature ? onSelectFeature('resume-builder') : onGetStarted()),
    },
    {
      title: 'Cover Letter Generator',
      desc: 'Generate tailored, persuasive cover letters with 18+ industry job role presets matching your target position.',
      icon: Mail,
      tag: 'Role Presets',
      action: () => (onSelectFeature ? onSelectFeature('cover-letter') : onGetStarted()),
    },
    {
      title: 'Job Description Analyzer',
      desc: 'Compare your qualifications against real job descriptions to identify skill gaps and hiring criteria.',
      icon: Briefcase,
      tag: 'Skill Gap Match',
      action: () => (onSelectFeature ? onSelectFeature('jd-analyzer') : onGetStarted()),
    },
    {
      title: 'Interview Preparation',
      desc: 'Practice role-specific technical and behavioral questions with STAR-framework coaching and answer feedback.',
      icon: Mic,
      tag: 'STAR Coaching',
      action: () => (onSelectFeature ? onSelectFeature('interview-prep') : onGetStarted()),
    },
  ];

  const quickPrompts = [
    'How do I tailor my resume for a Software Developer role?',
    'What skills are employers looking for in a Data Analyst?',
    'Review my attached resume for ATS keywords and formatting',
    'How do I prepare for a behavioral interview using STAR?',
  ];

  return (
    <div className="relative min-h-full flex-1 overflow-y-auto bg-slate-50 text-slate-900 transition-colors dark:bg-[#0b1120] dark:text-slate-50">
      {/* Subtle modern background gradient lighting */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-[600px] overflow-hidden opacity-70 dark:opacity-40"
        aria-hidden="true"
      >
        <div className="absolute left-1/2 -top-40 h-[520px] w-[880px] -translate-x-1/2 rounded-full bg-gradient-to-b from-blue-500/25 via-indigo-500/15 to-transparent blur-3xl" />
      </div>

      <div className="relative mx-auto flex max-w-6xl flex-col px-4 py-8 sm:px-6 md:py-14 lg:px-8">
        {/* Hero Section */}
        <div className="mx-auto flex max-w-3xl flex-col items-center text-center">
          {/* Logo & Brand Pill */}
          <div className="mb-6 flex items-center gap-3">
            <JobNovaLogoMark size={44} />
            <span className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
              JobNova
            </span>
          </div>

          {/* Heading */}
          <h1 className="mb-4 text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl lg:text-6xl dark:text-slate-50">
            Welcome to <span className="bg-gradient-to-r from-blue-600 to-indigo-600 bg-clip-text text-transparent dark:from-blue-400 dark:to-indigo-300">JobNova!</span>
          </h1>

          {/* Subtitle */}
          <p className="mb-6 text-lg font-medium text-slate-700 sm:text-xl dark:text-slate-200">
            Your AI-powered career and job application assistant.
          </p>

          {/* Short Description */}
          <p className="mb-8 max-w-2xl text-sm leading-relaxed text-slate-600 sm:text-base dark:text-slate-300">
            JobNova simplifies your entire job search journey. Build ATS-friendly resumes, analyze job descriptions, practice interview questions, generate custom cover letters, and chat with our specialized career advisor—uploading documents and pictures directly inside the chat.
          </p>

          {/* Prominent Get Started Button */}
          <div className="flex flex-col items-center gap-3 sm:flex-row">
            <button
              type="button"
              onClick={onGetStarted}
              className="group inline-flex min-h-[50px] items-center justify-center gap-2.5 rounded-xl bg-blue-700 px-8 py-3 text-base font-semibold text-white shadow-lg shadow-blue-700/20 transition-all hover:bg-blue-800 hover:shadow-xl hover:shadow-blue-700/30 focus:outline-hidden focus:ring-2 focus:ring-blue-600 focus:ring-offset-2 active:scale-[0.99] dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              <span>{isAuthenticated ? 'Open JobNova Chatbot' : 'Get Started with JobNova'}</span>
              <ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-1" />
            </button>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-center gap-4 text-xs text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              Direct File &amp; PDF Uploads in Chat
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              Specialized Career Gemini AI
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              Secure SQLite Storage
            </span>
          </div>

          {isAuthenticated && userName && (
            <div className="mt-5 rounded-lg border border-blue-200/60 bg-blue-50/50 px-4 py-1.5 text-xs text-blue-900 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-200">
              Signed in as <strong>{userName}</strong> &bull; Ready to assist with your career goals
            </div>
          )}
        </div>

        {/* ChatGPT-Style Chatbot Feature Showcase */}
        <div className="mt-14 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="border-b border-slate-200 bg-slate-50/70 px-5 py-3.5 dark:border-slate-800 dark:bg-slate-950/50">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="flex h-3 w-3 rounded-full bg-red-400/80" />
                <span className="flex h-3 w-3 rounded-full bg-amber-400/80" />
                <span className="flex h-3 w-3 rounded-full bg-emerald-400/80" />
                <span className="ml-2 text-xs font-semibold text-slate-600 dark:text-slate-400">
                  JobNova AI Chatbot Preview
                </span>
              </div>
              <span className="text-[11px] font-medium text-blue-700 dark:text-blue-400">
                (+) In-Chat Attachment Support
              </span>
            </div>
          </div>

          <div className="p-5 sm:p-7">
            <div className="mx-auto flex max-w-2xl flex-col gap-4">
              {/* User Message Simulation */}
              <div className="flex justify-end">
                <div className="max-w-[85%] rounded-2xl bg-blue-700 px-4 py-3 text-sm text-white shadow-xs dark:bg-blue-600">
                  <div className="mb-2 flex items-center gap-2 rounded-lg bg-blue-800/60 px-2.5 py-1.5 text-xs text-blue-100">
                    <Paperclip className="h-3.5 w-3.5" />
                    <span className="font-medium">Attached: Resume_Frontend_2026.pdf (142 KB)</span>
                  </div>
                  <p className="leading-relaxed">
                    Could you analyze my resume and tell me what technical skills I should highlight for a Senior React Engineer role?
                  </p>
                </div>
              </div>

              {/* AI Assistant Message Simulation */}
              <div className="flex justify-start gap-3">
                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-700 text-xs font-bold text-white shadow-xs">
                  JN
                </span>
                <div className="max-w-[85%] rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-800 dark:border-slate-800 dark:bg-slate-800/70 dark:text-slate-100">
                  <p className="mb-2 font-semibold text-blue-700 dark:text-blue-400">
                    Analysis based on your uploaded resume:
                  </p>
                  <ul className="space-y-1.5 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                    <li>&bull; <strong>Strong Foundation:</strong> Your 3+ years with React, TypeScript, and state management are clear.</li>
                    <li>&bull; <strong>Recommended Additions:</strong> Emphasize experience with performance optimization (Lighthouse, Core Web Vitals) and SSR/Next.js.</li>
                    <li>&bull; <strong>Measurable Impact:</strong> Quantify your achievements (e.g., &quot;Reduced load time by 35%&quot;).</li>
                  </ul>
                  <div className="mt-3 flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                    <Sparkles className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                    <span>Gemini Multimodal Career Intelligence</span>
                  </div>
                </div>
              </div>

              {/* Sample Prompt Starters */}
              <div className="mt-3">
                <p className="mb-2 text-center text-xs font-medium text-slate-500 dark:text-slate-400">
                  Try asking questions like these:
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  {quickPrompts.map((q, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={onGetStarted}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Comprehensive Feature Grid */}
        <div className="mt-16">
          <div className="mb-8 text-center">
            <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-slate-50">
              Everything You Need to Succeed
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              Specialized tools designed to make every step of your application stand out.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((feat, idx) => {
              const Icon = feat.icon;
              return (
                <div
                  key={idx}
                  onClick={feat.action}
                  className="group relative flex cursor-pointer flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 transition-all hover:border-blue-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900 dark:hover:border-blue-500/50"
                >
                  <div>
                    <div className="mb-3.5 flex items-center justify-between">
                      <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-400">
                        <Icon className="h-5 w-5" />
                      </div>
                      <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        {feat.tag}
                      </span>
                    </div>
                    <h3 className="mb-1.5 text-base font-bold text-slate-900 group-hover:text-blue-700 dark:text-slate-50 dark:group-hover:text-blue-400">
                      {feat.title}
                    </h3>
                    <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      {feat.desc}
                    </p>
                  </div>

                  <div className="mt-4 flex items-center gap-1 text-xs font-semibold text-blue-700 group-hover:underline dark:text-blue-400">
                    <span>Open tool</span>
                    <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Bottom CTA Banner */}
        <div className="my-14 rounded-2xl border border-blue-200 bg-gradient-to-br from-blue-50 via-white to-indigo-50 p-6 text-center shadow-xs dark:border-blue-900/60 dark:from-slate-900 dark:via-slate-900 dark:to-blue-950/40 sm:p-10">
          <div className="mx-auto max-w-xl">
            <div className="mx-auto mb-3 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-700 text-white shadow-sm dark:bg-blue-600">
              <Zap className="h-6 w-6" />
            </div>
            <h2 className="mb-2 text-2xl font-bold text-slate-900 dark:text-slate-50">
              Ready to Accelerate Your Career?
            </h2>
            <p className="mb-6 text-sm text-slate-600 dark:text-slate-300">
              Get personalized feedback on your resume, tailored cover letters, and interview coaching in seconds.
            </p>
            <button
              type="button"
              onClick={onGetStarted}
              className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-blue-700 px-7 py-2.5 text-sm font-semibold text-white shadow-md transition-all hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              <span>Get Started Now</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Footer */}
        <footer className="border-t border-slate-200 py-6 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
          <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2">
            <span>&copy; {new Date().getFullYear()} JobNova AI. All rights reserved.</span>
            <span className="inline-flex items-center gap-1">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              Private SQLite database isolation
            </span>
            <a href="#admin" className="hover:text-blue-700 dark:hover:text-blue-400">
              Admin Console
            </a>
          </div>
        </footer>
      </div>
    </div>
  );
}
