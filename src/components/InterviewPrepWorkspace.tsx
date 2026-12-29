import React, { useEffect, useState } from 'react';
import { BookOpen, Eye, EyeOff, FilePlus2, Mic, Send, Sparkles, Trash2 } from 'lucide-react';
import { authFetch } from '../lib/authClient';

interface InterviewQuestion {
  index: number;
  question: string;
  questionType: string;
  difficulty: 'Foundational' | 'Intermediate' | 'Challenging';
  keyPoints: string[];
  sampleAnswer: string;
}

interface AnswerFeedback {
  readinessSignal: string;
  overallAssessment: string;
  strengths: string[];
  gapsOrMissedPoints: string[];
  improvementSuggestions: string[];
  improvedSampleAnswer: string;
}

interface InterviewAttempt {
  id: number;
  questionIndex: number;
  questionText: string;
  userAnswer: string;
  feedback: AnswerFeedback;
  createdAt: string;
}

interface InterviewSession {
  id: number;
  title: string;
  category: string;
  categoryLabel: string;
  experienceLevel: string;
  experienceLevelLabel: string;
  targetRole: string;
  questions: InterviewQuestion[];
  prepTips: string[];
  disclaimer: string;
  attempts: InterviewAttempt[];
  createdAt: string;
}

interface InterviewPrepWorkspaceProps {
  onRequestConfirm: (
    title: string,
    message: string,
    proceedLabel: string,
    onConfirm: () => void,
  ) => void;
}

const CATEGORIES = [
  { key: 'hr', label: 'HR Interview' },
  { key: 'technical', label: 'Technical Interview' },
  { key: 'fresher', label: 'Fresher Interview' },
  { key: 'bca', label: 'BCA Interview' },
  { key: 'software_developer', label: 'Software Developer Interview' },
  { key: 'data_analyst', label: 'Data Analyst Interview' },
];

export default function InterviewPrepWorkspace({
  onRequestConfirm,
}: InterviewPrepWorkspaceProps) {
  const [savedSessions, setSavedSessions] = useState<InterviewSession[]>([]);

  const [activeId, setActiveId] = useState<number | null>(null);
  const [category, setCategory] = useState('hr');
  const [experienceLevel, setExperienceLevel] = useState('fresher');
  const [targetRole, setTargetRole] = useState('');
  const [questionCount, setQuestionCount] = useState(5);
  const [activeMode, setActiveMode] = useState<'mock' | 'bank'>('mock');
  const [currentIndex, setCurrentIndex] = useState(0);
  const [showSample, setShowSample] = useState(false);
  const [answerDraft, setAnswerDraft] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [banner, setBanner] = useState<{ msg: string; type: 'info' | 'error' | 'success' } | null>(
    null,
  );

  useEffect(() => {
    void (async () => {
      try {
        const res = await authFetch('/api/interview/sessions');
        if (!res.ok) return;
        const payload = await res.json().catch(() => ({}));
        if (Array.isArray(payload.sessions)) {
          setSavedSessions(payload.sessions as InterviewSession[]);
        }
      } catch {
        // Ignore transient load errors
      }
    })();
  }, []);

  const activeSession = savedSessions.find((s) => s.id === activeId) ?? null;
  const currentQuestion = activeSession?.questions[currentIndex] ?? null;

  const getLatestAttempt = (sess: InterviewSession | null, qIdx: number): InterviewAttempt | null => {
    if (!sess) return null;
    for (let i = sess.attempts.length - 1; i >= 0; i -= 1) {
      if (sess.attempts[i].questionIndex === qIdx) return sess.attempts[i];
    }
    return null;
  };

  const activeAttempt = getLatestAttempt(activeSession, currentIndex);

  useEffect(() => {
    const attempt = getLatestAttempt(activeSession, currentIndex);
    setAnswerDraft(attempt ? attempt.userAnswer : '');
  }, [activeId, currentIndex, activeSession?.attempts.length]);

  const handleGenerate = async () => {
    if (isGenerating) return;
    setBanner(null);
    setIsGenerating(true);
    try {
      const res = await authFetch('/api/interview/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category,
          experienceLevel,
          targetRole: targetRole.trim(),
          questionCount,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.session) {
        throw new Error(data.error || `Generation failed (HTTP ${res.status}).`);
      }

      const created = data.session as InterviewSession;
      setSavedSessions((prev) => [created, ...prev.slice(0, 24)]);
      setActiveId(created.id);
      setCurrentIndex(0);
      setShowSample(false);
      setActiveMode('mock');
      setBanner({
        msg: 'Interview preparation pack ready. Answer questions in Mock Interview mode or browse the Question Bank & Prep Tips.',
        type: 'success',
      });
    } catch (e) {
      setBanner({
        msg: e instanceof Error ? e.message : 'Unable to generate interview questions.',
        type: 'error',
      });
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSubmitAnswer = async () => {
    if (isSubmitting || !activeSession || !currentQuestion) return;
    const trimmed = answerDraft.trim();
    if (trimmed.length < 12) {
      setBanner({
        msg: 'Please write at least 12 characters in your answer before submitting for feedback.',
        type: 'error',
      });
      return;
    }

    setBanner(null);
    setIsSubmitting(true);
    try {
      const res = await authFetch(`/api/interview/sessions/${activeSession.id}/answer`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          questionIndex: currentIndex,
          answer: trimmed,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.attempt) {
        throw new Error(data.error || `Evaluation failed (HTTP ${res.status}).`);
      }

      const attempt = data.attempt as InterviewAttempt;
      setSavedSessions((prev) =>
        prev.map((s) =>
          s.id === activeSession.id ? { ...s, attempts: [...s.attempts, attempt] } : s,
        ),
      );
      setBanner({
        msg: 'Answer evaluated! Review the constructive feedback and suggestions below.',
        type: 'success',
      });
    } catch (e) {
      setBanner({
        msg: e instanceof Error ? e.message : 'Unable to evaluate answer.',
        type: 'error',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = () => {
    if (!activeSession) return;
    onRequestConfirm(
      'Delete Interview Session',
      `Remove "${activeSession.title}" and its mock answers?`,
      'Delete',
      () => {
        void (async () => {
          const r = await authFetch(`/api/interview/sessions/${activeSession.id}`, { method: 'DELETE' });
          if (r.ok) {
            setSavedSessions((prev) => prev.filter((s) => s.id !== activeSession.id));
            setActiveId(null);
            setBanner({ msg: 'Interview session deleted.', type: 'success' });
          } else {
            setBanner({ msg: 'Unable to delete interview session.', type: 'error' });
          }
        })();
      },
    );
  };

  return (
    <div className="flex-1 overflow-y-auto px-5 py-6 md:px-7">
      <div className="mx-auto flex max-w-[1160px] flex-col gap-4">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-50">
              Interview Preparation
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Generate category-specific interview questions, study sample answers and prep tips, and practice interactive mock interviews with AI feedback.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Saved Interview Sessions"
              value={activeId ? String(activeId) : ''}
              onChange={(e) => {
                const val = e.target.value;
                setActiveId(val ? Number(val) : null);
                setCurrentIndex(0);
                setShowSample(false);
                setBanner(null);
              }}
              className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              <option value="">
                {savedSessions.length ? 'Start New Interview Session' : 'No saved sessions yet'}
              </option>
              {savedSessions.map((s) => (
                <option key={s.id} value={String(s.id)}>
                  {s.title} ({s.attempts.length} answered)
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => {
                setActiveId(null);
                setBanner(null);
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
            >
              <FilePlus2 className="h-3.5 w-3.5" />
              <span>New</span>
            </button>

            {activeSession && (
              <button
                type="button"
                onClick={handleDelete}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-red-600 hover:border-red-500 hover:bg-red-50 dark:border-slate-700 dark:bg-slate-800 dark:text-red-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Delete</span>
              </button>
            )}
          </div>
        </header>

        {banner && (
          <div
            role="status"
            className={`flex items-center justify-between gap-3 rounded-lg border px-3.5 py-2 text-[13px] font-medium ${
              banner.type === 'error'
                ? 'border-red-300 bg-red-50 text-red-700 dark:border-red-500/40 dark:bg-red-500/15 dark:text-red-300'
                : banner.type === 'success'
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300'
                  : 'border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-500/35 dark:bg-blue-500/15 dark:text-blue-300'
            }`}
          >
            <span>{banner.msg}</span>
            <button
              type="button"
              onClick={() => setBanner(null)}
              className="text-xs font-semibold underline"
            >
              Dismiss
            </button>
          </div>
        )}

        <section className="flex flex-col gap-3.5 rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600 dark:text-slate-300">
              <span>Interview Category</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-normal text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                {CATEGORIES.map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600 dark:text-slate-300">
              <span>Candidate Level</span>
              <select
                value={experienceLevel}
                onChange={(e) => setExperienceLevel(e.target.value)}
                className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-normal text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="fresher">Fresher / Recent Graduate</option>
                <option value="student">Student / Campus Placement</option>
                <option value="junior">Junior (0–2 Years Experience)</option>
                <option value="experienced">Experienced Professional</option>
              </select>
            </label>

            <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600 dark:text-slate-300">
              <span>Questions</span>
              <select
                value={questionCount}
                onChange={(e) => setQuestionCount(Number(e.target.value))}
                className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-normal text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value={4}>4 Questions</option>
                <option value={5}>5 Questions</option>
                <option value={6}>6 Questions</option>
              </select>
            </label>

            <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600 dark:text-slate-300 md:col-span-3">
              <span>Specific Role or Focus Topics (Optional)</span>
              <input
                type="text"
                value={targetRole}
                onChange={(e) => setTargetRole(e.target.value)}
                placeholder="e.g., Backend Python Intern, SQL & Power BI, Java OOPs"
                className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-normal text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </label>
          </div>

          <div>
            <button
              type="button"
              disabled={isGenerating}
              onClick={handleGenerate}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              <Sparkles className="h-4 w-4" />
              <span>
                {isGenerating ? 'Generating Interview Pack...' : 'Generate Interview Set & Start Mock'}
              </span>
            </button>
          </div>
        </section>

        {!activeSession ? (
          <div className="rounded-xl border border-slate-200 bg-white p-7 text-center dark:border-slate-800 dark:bg-slate-900">
            <div className="mx-auto mb-2.5 flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-400">
              <Mic className="h-5 w-5" />
            </div>
            <h2 className="mb-1 text-base font-bold text-slate-900 dark:text-slate-50">
              Interactive Mock Interviews &amp; Structured Question Bank
            </h2>
            <p className="mx-auto max-w-[620px] text-sm text-slate-600 dark:text-slate-300">
              Choose an interview category above (HR, Technical, Fresher, BCA, Software Developer, or Data Analyst) to practice answering questions with instant AI coaching, improvement suggestions, and sample answers.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="mb-1 font-mono text-xs text-slate-500 dark:text-slate-400">
                    {activeSession.categoryLabel} · {activeSession.experienceLevelLabel} ·{' '}
                    {activeSession.questions.length} questions
                  </p>
                  <h2 className="text-xl font-bold text-slate-900 dark:text-slate-50">
                    {activeSession.title}
                  </h2>
                </div>

                <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-800">
                  <button
                    type="button"
                    onClick={() => setActiveMode('mock')}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold ${
                      activeMode === 'mock'
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-50'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Mic className="h-3.5 w-3.5" />
                    <span>Interactive Mock Interview</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveMode('bank')}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold ${
                      activeMode === 'bank'
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-50'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    <span>Question Bank &amp; Prep Tips</span>
                  </button>
                </div>
              </div>

              <p className="mt-3 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
                {activeSession.disclaimer}
              </p>
            </section>

            {activeMode === 'mock' && currentQuestion && (
              <div className="flex flex-col gap-4">
                <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <span className="rounded border border-slate-200 bg-slate-100 px-2.5 py-1 font-mono text-xs font-bold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                      Question {currentIndex + 1} of {activeSession.questions.length}
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      <span className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                        {currentQuestion.questionType}
                      </span>
                      <span className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                        {currentQuestion.difficulty}
                      </span>
                    </div>
                  </div>

                  <div className="mb-4 flex flex-wrap gap-1.5">
                    {activeSession.questions.map((_, idx) => {
                      const answered = Boolean(getLatestAttempt(activeSession, idx));
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => {
                            setCurrentIndex(idx);
                            setShowSample(false);
                          }}
                          className={`rounded border px-2.5 py-1 font-mono text-xs font-bold ${
                            idx === currentIndex
                              ? 'border-blue-700 bg-blue-700 text-white'
                              : answered
                                ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300'
                                : 'border-slate-300 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                          }`}
                        >
                          Q{idx + 1}
                        </button>
                      );
                    })}
                  </div>

                  <h3 className="mb-3 text-lg font-bold leading-snug text-slate-900 dark:text-slate-50">
                    {currentQuestion.question}
                  </h3>

                  <button
                    type="button"
                    onClick={() => setShowSample((prev) => !prev)}
                    className="mb-3 inline-flex items-center gap-1.5 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 dark:border-blue-500/35 dark:bg-blue-500/15 dark:text-blue-300"
                  >
                    {showSample ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    <span>{showSample ? 'Hide Sample Answer' : 'Reveal Sample Answer'}</span>
                  </button>

                  {showSample && (
                    <div className="mb-4 rounded-lg border border-blue-200 bg-blue-50/70 p-3.5 dark:border-blue-500/30 dark:bg-blue-500/10">
                      <h4 className="mb-1 text-xs font-bold text-slate-800 dark:text-slate-100">
                        Key Points to Cover
                      </h4>
                      <ul className="mb-2.5 list-disc space-y-1 pl-5 text-xs text-slate-700 dark:text-slate-300">
                        {currentQuestion.keyPoints.map((kp, i) => (
                          <li key={i}>{kp}</li>
                        ))}
                      </ul>
                      <h4 className="mb-1 text-xs font-bold text-slate-800 dark:text-slate-100">
                        Sample Answer
                      </h4>
                      <p className="text-sm leading-relaxed text-slate-800 dark:text-slate-200">
                        {currentQuestion.sampleAnswer}
                      </p>
                    </div>
                  )}

                  <label className="flex flex-col gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                    <span>Your Mock Interview Answer</span>
                    <textarea
                      rows={5}
                      value={answerDraft}
                      onChange={(e) => setAnswerDraft(e.target.value)}
                      placeholder="Type how you would answer this question in an interview..."
                      className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-normal text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </label>

                  <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={currentIndex === 0}
                        onClick={() => {
                          setCurrentIndex((i) => Math.max(0, i - 1));
                          setShowSample(false);
                        }}
                        className="inline-flex h-9 items-center rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      >
                        Previous
                      </button>
                      <button
                        type="button"
                        disabled={currentIndex >= activeSession.questions.length - 1}
                        onClick={() => {
                          setCurrentIndex((i) =>
                            Math.min(activeSession.questions.length - 1, i + 1),
                          );
                          setShowSample(false);
                        }}
                        className="inline-flex h-9 items-center rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      >
                        Next Question
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={handleSubmitAnswer}
                      className="inline-flex h-10 items-center gap-2 rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-500"
                    >
                      <Send className="h-3.5 w-3.5" />
                      <span>
                        {isSubmitting ? 'Analyzing Answer...' : 'Submit Answer for AI Feedback'}
                      </span>
                    </button>
                  </div>
                </section>

                {activeAttempt && (
                  <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                    <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-base font-bold text-slate-900 dark:text-slate-50">
                        Mock Interview Feedback
                      </h3>
                      <span className="rounded-md border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-xs font-bold text-blue-700 dark:border-blue-500/35 dark:bg-blue-500/15 dark:text-blue-300">
                        {activeAttempt.feedback.readinessSignal}
                      </span>
                    </div>
                    <p className="text-sm leading-relaxed text-slate-800 dark:text-slate-200">
                      {activeAttempt.feedback.overallAssessment}
                    </p>

                    <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
                      <div>
                        <h4 className="mb-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                          Strengths in Your Answer
                        </h4>
                        <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700 dark:text-slate-300">
                          {(activeAttempt.feedback.strengths || []).map((s, i) => (
                            <li key={i}>{s}</li>
                          ))}
                        </ul>
                      </div>
                      <div>
                        <h4 className="mb-1.5 text-xs font-bold text-amber-700 dark:text-amber-400">
                          Missing Points or Gaps
                        </h4>
                        <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700 dark:text-slate-300">
                          {(activeAttempt.feedback.gapsOrMissedPoints || []).map((g, i) => (
                            <li key={i}>{g}</li>
                          ))}
                        </ul>
                      </div>
                    </div>

                    <div className="mt-4">
                      <h4 className="mb-1.5 text-xs font-bold text-slate-800 dark:text-slate-100">
                        Ways to Improve Your Answer
                      </h4>
                      <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700 dark:text-slate-300">
                        {(activeAttempt.feedback.improvementSuggestions || []).map((tip, i) => (
                          <li key={i}>{tip}</li>
                        ))}
                      </ul>
                    </div>

                    <div className="mt-4 rounded-lg border border-blue-200 bg-blue-50/70 p-3.5 dark:border-blue-500/30 dark:bg-blue-500/10">
                      <h4 className="mb-1 text-xs font-bold text-blue-800 dark:text-blue-300">
                        Suggested Refined Version (Grounded in Your Response)
                      </h4>
                      <p className="text-sm leading-relaxed text-slate-800 dark:text-slate-200">
                        {activeAttempt.feedback.improvedSampleAnswer}
                      </p>
                    </div>
                  </section>
                )}
              </div>
            )}

            {activeMode === 'bank' && (
              <div className="flex flex-col gap-4">
                <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                  <h3 className="mb-2.5 text-base font-bold text-slate-900 dark:text-slate-50">
                    Interview Preparation Tips
                  </h3>
                  <ul className="list-disc space-y-1.5 pl-5 text-sm text-slate-700 dark:text-slate-300">
                    {activeSession.prepTips.map((tip, idx) => (
                      <li key={idx}>{tip}</li>
                    ))}
                  </ul>
                </section>

                {activeSession.questions.map((q, idx) => (
                  <article
                    key={idx}
                    className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900"
                  >
                    <div className="mb-2 flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <span className="text-xs font-bold text-blue-700 dark:text-blue-400">
                          Question {idx + 1} · {q.questionType}
                        </span>
                        <h3 className="mt-0.5 text-base font-bold text-slate-900 dark:text-slate-50">
                          {q.question}
                        </h3>
                      </div>
                      <span className="rounded border border-slate-200 bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                        {q.difficulty}
                      </span>
                    </div>

                    <h4 className="mt-3 text-xs font-bold text-slate-700 dark:text-slate-200">
                      Key Points to Cover
                    </h4>
                    <ul className="mt-1 list-disc space-y-1 pl-5 text-xs text-slate-600 dark:text-slate-300">
                      {q.keyPoints.map((kp, kIdx) => (
                        <li key={kIdx}>{kp}</li>
                      ))}
                    </ul>

                    <div className="mt-3 border-t border-slate-200 pt-3 dark:border-slate-800">
                      <h4 className="text-xs font-bold text-slate-700 dark:text-slate-200">
                        Sample Answer
                      </h4>
                      <p className="mt-1 text-sm leading-relaxed text-slate-800 dark:text-slate-200">
                        {q.sampleAnswer}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setCurrentIndex(idx);
                        setShowSample(false);
                        setActiveMode('mock');
                      }}
                      className="mt-3 inline-flex h-8 items-center rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    >
                      Practice This Question in Mock Mode
                    </button>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
