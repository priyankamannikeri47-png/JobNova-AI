import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, FileSearch, Info, ShieldCheck, Trash2, Upload } from 'lucide-react';
import { authFetch } from '../lib/authClient';

interface SectionStatusItem {
  name: string;
  status: 'Present' | 'Incomplete' | 'Missing';
  note: string;
}

interface ReviewBlock {
  status: string;
  observations: string[];
  recommendations: string[];
}

interface SkillsReviewBlock extends ReviewBlock {
  highlightedSkills: string[];
}

interface GrammarItem {
  issue: string;
  originalExcerpt: string;
  suggestedRewrite: string;
  explanation: string;
}

interface UnclearItem {
  section: string;
  issue: string;
  clarificationPrompt: string;
}

interface SuggestionItem {
  priority: 'High' | 'Medium' | 'Low';
  area: string;
  recommendation: string;
}

interface AtsCriterion {
  key: 'sections' | 'skills' | 'formatting' | 'readability' | 'keyword_matching';
  label: string;
  score: number;
  maxScore: number;
  status: 'Strong' | 'Fair' | 'Needs Attention' | 'Not Provided';
  explanation: string;
}

interface AtsScoreBreakdown {
  overallScore: number;
  maxScore: number;
  bandLabel: string;
  hasJobDescription: boolean;
  jobDescriptionLength: number;
  criteria: AtsCriterion[];
  matchedKeywords: string[];
  missingKeywords: string[];
  keywordMatchPercentage: number | null;
  disclaimer: string;
}

interface AnalysisReport {
  overview: {
    readinessLevel: string;
    summary: string;
    strengths: string[];
    wordCountAssessment: string;
    transparencyDisclaimer: string;
  };
  atsScore?: AtsScoreBreakdown;
  contactSignals: {
    hasEmail: boolean;
    hasPhone: boolean;
    hasLinkedIn: boolean;
    hasGitHub: boolean;
    hasPortfolioUrl: boolean;
    wordCount: number;
  };
  sectionsDetected: SectionStatusItem[];
  missingOrIncompleteSections: string[];
  contactReview: ReviewBlock;
  educationReview: ReviewBlock;
  skillsReview: SkillsReviewBlock;
  projectReview: ReviewBlock;
  experienceReview: ReviewBlock;
  grammarAndWording: GrammarItem[];
  unclearDescriptions: UnclearItem[];
  improvementSuggestions: SuggestionItem[];
  actionableChecklist: string[];
}

interface AnalysisRecord {
  id: number;
  originalFilename: string;
  fileExt: string;
  fileSizeBytes: number;
  wordCount: number;
  targetRole: string;
  readinessLevel: string;
  atsOverallScore?: number | null;
  createdAt: string;
  report: AnalysisReport;
}

interface SessionAnalysisEntry {
  id: number;
  originalFilename: string;
  readinessLevel: string;
  atsOverallScore?: number | null;
}

interface ResumeAnalyzerWorkspaceProps {
  onRequestConfirm: (
    title: string,
    message: string,
    proceedLabel: string,
    onConfirm: () => void,
  ) => void;
}

const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED_EXT = ['.pdf', '.docx'];
const ALLOWED_MIME = [
  'application/pdf',
  'application/x-pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/octet-stream',
  'application/zip',
];

function formatBytes(bytes: number): string {
  if (!bytes || bytes < 1024) return `${Math.max(1, bytes || 0)} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function statusToneClasses(status: string): string {
  const s = status.toLowerCase();
  if (s.includes('strong') || s.includes('complete') || s === 'present' || s === 'well-structured') {
    return 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300';
  }
  if (s.includes('missing') || s.includes('significant') || s.includes('low ats')) {
    return 'border-red-200 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-500/15 dark:text-red-300';
  }
  if (s.includes('need') || s.includes('incomplete') || s.includes('developing') || s.includes('fair') || s.includes('good foundation')) {
    return 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300';
  }
  return 'border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300';
}

function scoreBarColor(scoreRatio: number): string {
  if (scoreRatio >= 0.78) return 'bg-emerald-600 dark:bg-emerald-500';
  if (scoreRatio >= 0.5) return 'bg-blue-600 dark:bg-blue-500';
  return 'bg-amber-500 dark:bg-amber-400';
}

function ReviewSectionCard({
  title,
  block,
  extraChips,
  signalPills,
  fullSpan,
}: {
  title: string;
  block: ReviewBlock;
  extraChips?: string[];
  signalPills?: Array<[string, boolean]>;
  fullSpan?: boolean;
}) {
  return (
    <article
      className={`rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900 ${
        fullSpan ? 'md:col-span-2' : ''
      }`}
    >
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[15px] font-bold text-slate-900 dark:text-slate-50">{title}</h2>
        <span
          className={`inline-flex rounded-md border px-2 py-0.5 text-xs font-bold ${statusToneClasses(block.status)}`}
        >
          {block.status}
        </span>
      </div>

      {signalPills && (
        <div className="mb-3 flex flex-wrap gap-1.5">
          {signalPills.map(([label, yes]) => (
            <span
              key={label}
              className={`rounded border px-2 py-0.5 text-[11.5px] font-semibold ${
                yes
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300'
                  : 'border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'
              }`}
            >
              {label}: {yes ? 'Yes' : 'No'}
            </span>
          ))}
        </div>
      )}

      {extraChips && extraChips.length > 0 && (
        <div className="mb-3 flex flex-wrap gap-1.5">
          {extraChips.map((chip) => (
            <span
              key={chip}
              className="rounded border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-slate-800 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-slate-100"
            >
              {chip}
            </span>
          ))}
        </div>
      )}

      {block.observations.length > 0 && (
        <div className="mb-2.5">
          <p className="mb-1 text-xs font-bold text-slate-600 dark:text-slate-300">Observations</p>
          <ul className="list-disc space-y-1 pl-5 text-[13.5px] text-slate-600 dark:text-slate-300">
            {block.observations.map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ul>
        </div>
      )}

      {block.recommendations.length > 0 && (
        <div>
          <p className="mb-1 text-xs font-bold text-slate-600 dark:text-slate-300">Recommendations</p>
          <ul className="list-disc space-y-1 pl-5 text-[13.5px] text-slate-600 dark:text-slate-300">
            {block.recommendations.map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ul>
        </div>
      )}
    </article>
  );
}

export default function ResumeAnalyzerWorkspace({
  onRequestConfirm,
}: ResumeAnalyzerWorkspaceProps) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [targetRole, setTargetRole] = useState('');
  const [jobDescription, setJobDescription] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [banner, setBanner] = useState<{ text: string; type: 'info' | 'error' | 'success' } | null>(
    null,
  );
  const [sessionEntries, setSessionEntries] = useState<SessionAnalysisEntry[]>([]);
  const [activeAnalysis, setActiveAnalysis] = useState<AnalysisRecord | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const res = await authFetch('/api/analyzer/analyses');
        if (!res.ok) return;
        const payload = await res.json().catch(() => ({}));
        const rows = Array.isArray(payload.analyses) ? (payload.analyses as Array<Record<string, unknown>>) : [];
        setSessionEntries(
          rows.map((r) => ({
            id: Number(r.id),
            originalFilename: String(r.originalFilename || 'resume'),
            readinessLevel: String(r.readinessLevel || 'Reviewed'),
            atsOverallScore: typeof r.atsOverallScore === 'number' ? r.atsOverallScore : null,
          })),
        );
      } catch {
        // Ignore transient load error
      }
    })();
  }, []);

  const validateFile = (file: File): string | null => {
    const lower = file.name.toLowerCase();
    if (!ALLOWED_EXT.some((ext) => lower.endsWith(ext))) {
      return 'Unsupported format. Please upload a PDF (.pdf) or DOCX (.docx) resume.';
    }
    if (file.type && !ALLOWED_MIME.includes(file.type.toLowerCase())) {
      return 'Unsupported file MIME type. Allowed formats: PDF, DOCX.';
    }
    if (file.size <= 0) return 'The selected file is empty.';
    if (file.size > MAX_BYTES) return 'Selected file exceeds the 5 MB limit.';
    return null;
  };

  const handleSelectFile = (file: File | null) => {
    if (!file) {
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }
    const err = validateFile(file);
    if (err) {
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      setBanner({ text: err, type: 'error' });
      return;
    }
    setBanner(null);
    setSelectedFile(file);
  };

  const handleAnalyze = async () => {
    if (!selectedFile || isAnalyzing) return;
    const err = validateFile(selectedFile);
    if (err) {
      setBanner({ text: err, type: 'error' });
      return;
    }

    setBanner(null);
    setIsAnalyzing(true);
    try {
      const formData = new FormData();
      formData.append('file', selectedFile);
      formData.append('targetRole', targetRole.trim());
      if (jobDescription.trim()) {
        formData.append('jobDescription', jobDescription.trim());
      }

      const res = await authFetch('/api/analyzer/upload', {
        method: 'POST',
        body: formData,
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok || !payload.analysis) {
        throw new Error(payload.error || `Resume analysis failed (HTTP ${res.status}).`);
      }

      const analysis = payload.analysis as AnalysisRecord;
      setActiveAnalysis(analysis);
      setSessionEntries((prev) => [
        {
          id: analysis.id,
          originalFilename: analysis.originalFilename,
          readinessLevel: analysis.readinessLevel || 'Reviewed',
          atsOverallScore:
            typeof analysis.report?.atsScore?.overallScore === 'number'
              ? analysis.report.atsScore.overallScore
              : null,
        },
        ...prev.filter((item) => item.id !== analysis.id),
      ]);
      setBanner({
        text: 'Resume analyzed securely. Personal contact identifiers were masked before AI review.',
        type: 'success',
      });
    } catch (e) {
      setBanner({
        text: e instanceof Error ? e.message : 'Unable to analyze uploaded resume.',
        type: 'error',
      });
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleSelectSessionEntry = async (idStr: string) => {
    if (!idStr) {
      setActiveAnalysis(null);
      return;
    }
    const entry = sessionEntries.find((item) => String(item.id) === idStr);
    if (!entry) return;
    try {
      const res = await authFetch(`/api/analyzer/analyses/${entry.id}`);
      const payload = await res.json().catch(() => ({}));
      if (!res.ok || !payload.analysis) {
        throw new Error(payload.error || 'Unable to load selected analysis.');
      }
      setActiveAnalysis(payload.analysis as AnalysisRecord);
    } catch (e) {
      setBanner({
        text: e instanceof Error ? e.message : 'Unable to load analysis.',
        type: 'error',
      });
    }
  };

  const handleDeleteActive = () => {
    if (!activeAnalysis) return;
    const targetId = activeAnalysis.id;

    onRequestConfirm(
      'Delete Stored Resume & Analysis',
      `Permanently remove "${activeAnalysis.originalFilename}" and its analysis report?`,
      'Delete',
      () => {
        void (async () => {
          try {
            const res = await authFetch(`/api/analyzer/analyses/${targetId}`, {
              method: 'DELETE',
            });
            if (!res.ok) {
              throw new Error('Failed to delete analysis.');
            }
            setSessionEntries((prev) => prev.filter((item) => item.id !== targetId));
            setActiveAnalysis(null);
            setBanner({
              text: 'Uploaded document analysis permanently deleted.',
              type: 'success',
            });
          } catch (e) {
            setBanner({
              text: e instanceof Error ? e.message : 'Unable to delete analysis.',
              type: 'error',
            });
          }
        })();
      },
    );
  };

  const report = activeAnalysis?.report ?? null;

  return (
    <div className="flex-1 overflow-y-auto px-5 py-6 md:px-7">
      <div className="mx-auto flex max-w-[1140px] flex-col gap-4">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="mb-1 text-2xl font-bold text-slate-900 dark:text-slate-50">
              AI Resume Analyzer
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Upload a PDF or DOCX resume for structured section review, grammar polish, skill
              highlights, and actionable guidance.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={activeAnalysis ? String(activeAnalysis.id) : ''}
              onChange={(e) => void handleSelectSessionEntry(e.target.value)}
              aria-label="Session Analyses"
              className="h-9 min-w-[200px] rounded-lg border border-slate-300 bg-white px-2.5 text-[13px] text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              <option value="">
                {sessionEntries.length
                  ? `Session Analyses (${sessionEntries.length})`
                  : 'No analyses in this session'}
              </option>
              {sessionEntries.map((item) => (
                <option key={item.id} value={String(item.id)}>
                  {item.originalFilename}
                  {typeof item.atsOverallScore === 'number' ? ` · ATS ${item.atsOverallScore}/100` : ''}
                  {` · ${item.readinessLevel}`}
                </option>
              ))}
            </select>

            {activeAnalysis && (
              <button
                type="button"
                onClick={handleDeleteActive}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-red-600 hover:border-red-500 hover:bg-red-50 dark:border-slate-700 dark:bg-slate-900 dark:text-red-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete Document
              </button>
            )}
          </div>
        </header>

        {banner && (
          <div
            role="status"
            className={`flex items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-[13px] font-medium ${
              banner.type === 'error'
                ? 'border-red-300 bg-red-50 text-red-700 dark:border-red-500/40 dark:bg-red-500/15 dark:text-red-300'
                : banner.type === 'success'
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300'
                  : 'border-blue-200 bg-blue-50 text-slate-800 dark:border-blue-500/35 dark:bg-blue-500/15 dark:text-slate-100'
            }`}
          >
            <span>{banner.text}</span>
            <button
              type="button"
              onClick={() => setBanner(null)}
              className="text-xs font-semibold underline"
            >
              Dismiss
            </button>
          </div>
        )}

        <div className="flex flex-col gap-3.5 rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div
            role="button"
            tabIndex={0}
            onClick={() => fileInputRef.current?.click()}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              const f = e.dataTransfer?.files?.[0] ?? null;
              if (f) handleSelectFile(f);
            }}
            className={`flex cursor-pointer flex-col items-center gap-2 rounded-lg border-2 border-dashed p-6 text-center transition-colors ${
              isDragging
                ? 'border-blue-600 bg-blue-50 dark:border-blue-500 dark:bg-blue-500/15'
                : 'border-slate-300 bg-slate-50 hover:border-blue-600 hover:bg-blue-50/60 dark:border-slate-700 dark:bg-slate-950 dark:hover:border-blue-500'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.docx"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0] ?? null;
                if (f) handleSelectFile(f);
              }}
            />
            <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-400">
              <Upload className="h-5 w-5" />
            </span>
            <p className="text-[15px] font-bold text-slate-900 dark:text-slate-50">
              Drag &amp; drop your resume here, or browse
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Supported formats: PDF (.pdf) and Word (.docx) · Max size: 5 MB · Personal contact
              identifiers are masked before AI review
            </p>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                fileInputRef.current?.click();
              }}
              className="mt-1 inline-flex min-h-[34px] items-center rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              Choose PDF or DOCX
            </button>
          </div>

          {selectedFile && (
            <div className="flex items-center justify-between gap-3 rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-[13.5px] dark:border-blue-500/35 dark:bg-blue-500/15">
              <div>
                <strong className="text-slate-900 dark:text-slate-50">{selectedFile.name}</strong>
                <span className="block text-xs text-slate-600 dark:text-slate-300">
                  {formatBytes(selectedFile.size)} · Ready for secure text extraction
                </span>
              </div>
              <button
                type="button"
                onClick={() => handleSelectFile(null)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                Remove
              </button>
            </div>
          )}

          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-end gap-3">
              <label className="flex min-w-[240px] flex-1 flex-col gap-1 text-xs font-semibold text-slate-600 dark:text-slate-300">
                <span>Target Role Focus (Optional)</span>
                <input
                  type="text"
                  value={targetRole}
                  onChange={(e) => setTargetRole(e.target.value)}
                  placeholder="e.g., Junior Backend Developer, Data Analyst Intern"
                  className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-[13.5px] font-normal text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </label>
              <button
                type="button"
                disabled={!selectedFile || isAnalyzing}
                onClick={() => void handleAnalyze()}
                className="inline-flex min-h-[38px] items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60 dark:bg-blue-600"
              >
                <FileSearch className="h-4 w-4" />
                <span>{isAnalyzing ? 'Analyzing Resume...' : 'Analyze Resume'}</span>
              </button>
            </div>

            <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600 dark:text-slate-300">
              <span>
                Job Description (Optional — enables 25-point keyword matching in your ATS score)
              </span>
              <textarea
                rows={3}
                value={jobDescription}
                onChange={(e) => setJobDescription(e.target.value)}
                placeholder="Paste a target job description (minimum 15 characters) to compare required keywords and skills against your resume..."
                className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-[13.5px] font-normal text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </label>
          </div>
        </div>

        {!report ? (
          <div className="rounded-xl border border-slate-200 bg-white p-7 text-center dark:border-slate-800 dark:bg-slate-900">
            <ShieldCheck className="mx-auto mb-2 h-7 w-7 text-blue-700 dark:text-blue-400" />
            <h2 className="mb-1 text-base font-bold text-slate-900 dark:text-slate-50">
              Transparent ATS Compatibility Score &amp; Section-by-Section Review
            </h2>
            <p className="mx-auto max-w-[640px] text-[13.5px] text-slate-600 dark:text-slate-300">
              Upload your PDF or DOCX resume above to get a transparent 100-point ATS compatibility
              breakdown across Resume Sections, Skills, Formatting, Readability, and optional
              Job-Description Keyword Matching, alongside full section and wording feedback.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {report.atsScore && (
              <section
                aria-label="ATS Compatibility Score"
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="mb-4 flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="mb-1 flex items-center gap-2">
                      <CheckCircle2 className="h-4.5 w-4.5 text-blue-700 dark:text-blue-400" />
                      <h2 className="text-lg font-bold text-slate-900 dark:text-slate-50">
                        ATS Compatibility Score
                      </h2>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      {report.atsScore.hasJobDescription
                        ? 'Scored with your provided job description across all 5 weighted criteria.'
                        : 'Scored without a job description across Sections (25), Skills (25), Formatting (25), and Readability (25).'}
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <div className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-slate-50">
                        {report.atsScore.overallScore}
                        <span className="text-sm font-semibold text-slate-500 dark:text-slate-400">
                          /{report.atsScore.maxScore}
                        </span>
                      </div>
                      <span
                        className={`inline-flex rounded-md border px-2 py-0.5 text-[11.5px] font-bold ${statusToneClasses(report.atsScore.bandLabel)}`}
                      >
                        {report.atsScore.bandLabel}
                      </span>
                    </div>
                  </div>
                </div>

                <div
                  className="mb-4 h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800"
                  role="progressbar"
                  aria-valuenow={report.atsScore.overallScore}
                  aria-valuemin={0}
                  aria-valuemax={report.atsScore.maxScore}
                >
                  <div
                    className={`h-full transition-all duration-300 ${scoreBarColor(report.atsScore.overallScore / 100)}`}
                    style={{ width: `${Math.min(100, Math.max(0, report.atsScore.overallScore))}%` }}
                  />
                </div>

                <div className="mb-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/80 px-3 py-2 text-xs leading-relaxed text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                  <Info className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{report.atsScore.disclaimer}</span>
                </div>

                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {report.atsScore.criteria.map((criterion) => {
                    const ratio = criterion.maxScore > 0 ? criterion.score / criterion.maxScore : 0;
                    const isLastFull = criterion.key === 'keyword_matching';
                    return (
                      <div
                        key={criterion.key}
                        className={`rounded-lg border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-700 dark:bg-slate-800/80 ${
                          isLastFull ? 'md:col-span-2' : ''
                        }`}
                      >
                        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[13.5px] font-bold text-slate-900 dark:text-slate-50">
                            {criterion.label}
                          </span>
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-bold text-slate-800 dark:text-slate-100">
                              {criterion.maxScore > 0
                                ? `${criterion.score} / ${criterion.maxScore}`
                                : 'Not Evaluated'}
                            </span>
                            <span
                              className={`rounded border px-2 py-0.5 text-[11px] font-bold ${statusToneClasses(criterion.status)}`}
                            >
                              {criterion.status}
                            </span>
                          </div>
                        </div>

                        {criterion.maxScore > 0 && (
                          <div className="mb-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                            <div
                              className={`h-full ${scoreBarColor(ratio)}`}
                              style={{ width: `${Math.min(100, Math.max(0, Math.round(ratio * 100)))}%` }}
                            />
                          </div>
                        )}

                        <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                          {criterion.explanation}
                        </p>

                        {criterion.key === 'keyword_matching' && report.atsScore?.hasJobDescription && (
                          <div className="mt-3 grid grid-cols-1 gap-2.5 border-t border-slate-200 pt-2.5 md:grid-cols-2 dark:border-slate-700">
                            <div>
                              <p className="mb-1 text-[11.5px] font-bold text-emerald-700 dark:text-emerald-300">
                                Matched Keywords ({report.atsScore.matchedKeywords.length})
                              </p>
                              {report.atsScore.matchedKeywords.length === 0 ? (
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                  None of the extracted job keywords were found verbatim.
                                </p>
                              ) : (
                                <div className="flex flex-wrap gap-1.5">
                                  {report.atsScore.matchedKeywords.map((kw) => (
                                    <span
                                      key={kw}
                                      className="rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11.5px] font-semibold text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-200"
                                    >
                                      {kw}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>
                            <div>
                              <p className="mb-1 text-[11.5px] font-bold text-amber-800 dark:text-amber-300">
                                Missing Keywords ({report.atsScore.missingKeywords.length})
                              </p>
                              {report.atsScore.missingKeywords.length === 0 ? (
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                  All extracted job keywords appeared in your resume.
                                </p>
                              ) : (
                                <div className="flex flex-wrap gap-1.5">
                                  {report.atsScore.missingKeywords.map((kw) => (
                                    <span
                                      key={kw}
                                      className="rounded border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11.5px] font-semibold text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-200"
                                    >
                                      {kw}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="mb-1 font-mono text-xs text-slate-500 dark:text-slate-400">
                    {activeAnalysis?.originalFilename} ({formatBytes(activeAnalysis?.fileSizeBytes || 0)}) ·{' '}
                    {activeAnalysis?.wordCount || 0} words
                    {activeAnalysis?.targetRole ? ` · Focus: ${activeAnalysis.targetRole}` : ''}
                  </p>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-slate-50">
                    Resume Overview
                  </h2>
                </div>
                <span
                  className={`inline-flex rounded-md border px-2.5 py-1 text-xs font-bold ${statusToneClasses(report.overview.readinessLevel)}`}
                >
                  {report.overview.readinessLevel}
                </span>
              </div>

              <p className="mb-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs leading-relaxed text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                {report.overview.transparencyDisclaimer}
              </p>

              <p className="mb-2 text-sm leading-relaxed text-slate-900 dark:text-slate-100">
                {report.overview.summary}
              </p>
              <p className="mb-3 text-[13px] text-slate-600 dark:text-slate-300">
                {report.overview.wordCountAssessment}
              </p>

              <h3 className="mb-1.5 text-[13.5px] font-bold text-slate-900 dark:text-slate-50">
                Key Strengths Observed
              </h3>
              <ul className="list-disc space-y-1 pl-5 text-[13.5px] text-slate-600 dark:text-slate-300">
                {report.overview.strengths.map((s, idx) => (
                  <li key={idx}>{s}</li>
                ))}
              </ul>
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <h2 className="mb-3 text-[15px] font-bold text-slate-900 dark:text-slate-50">
                Section Completeness &amp; Missing Elements
              </h2>
              <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                {report.sectionsDetected.map((sec, idx) => (
                  <div
                    key={idx}
                    className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13.5px] font-bold text-slate-900 dark:text-slate-50">
                        {sec.name}
                      </span>
                      <span
                        className={`rounded border px-2 py-0.5 text-[11.5px] font-bold ${statusToneClasses(sec.status)}`}
                      >
                        {sec.status}
                      </span>
                    </div>
                    {sec.note && (
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{sec.note}</p>
                    )}
                  </div>
                ))}
              </div>

              <div className="mt-3.5 border-t border-slate-200 pt-3 dark:border-slate-800">
                <h3 className="mb-1.5 text-[13.5px] font-bold text-slate-900 dark:text-slate-50">
                  Missing or Incomplete Sections
                </h3>
                <ul className="list-disc space-y-1 pl-5 text-[13.5px] text-slate-600 dark:text-slate-300">
                  {(report.missingOrIncompleteSections.length
                    ? report.missingOrIncompleteSections
                    : ['All major core resume sections appear present.']
                  ).map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              </div>
            </section>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <ReviewSectionCard
                title="Contact Information Review"
                block={report.contactReview}
                signalPills={[
                  ['Email', report.contactSignals.hasEmail],
                  ['Phone', report.contactSignals.hasPhone],
                  ['LinkedIn', report.contactSignals.hasLinkedIn],
                  ['GitHub', report.contactSignals.hasGitHub],
                  ['Portfolio', report.contactSignals.hasPortfolioUrl],
                ]}
              />
              <ReviewSectionCard title="Education Review" block={report.educationReview} />
              <ReviewSectionCard
                title="Skills Review & Highlights"
                block={report.skillsReview}
                extraChips={report.skillsReview.highlightedSkills}
              />
              <ReviewSectionCard title="Project Review" block={report.projectReview} />
              <ReviewSectionCard title="Experience Review" block={report.experienceReview} fullSpan />
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                <h2 className="mb-3 text-[15px] font-bold text-slate-900 dark:text-slate-50">
                  Grammar &amp; Professional Wording
                </h2>
                <div className="flex flex-col gap-2.5">
                  {report.grammarAndWording.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      No major grammar or phrasing errors were flagged.
                    </p>
                  ) : (
                    report.grammarAndWording.map((g, idx) => (
                      <div
                        key={idx}
                        className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-700 dark:bg-slate-800"
                      >
                        <div className="mb-1 font-bold text-slate-900 dark:text-slate-50">
                          {g.issue}
                        </div>
                        {g.originalExcerpt && (
                          <p className="text-red-600 dark:text-red-400">
                            Current: &ldquo;{g.originalExcerpt}&rdquo;
                          </p>
                        )}
                        {g.suggestedRewrite && (
                          <p className="mt-0.5 font-semibold text-emerald-700 dark:text-emerald-400">
                            Suggested: &ldquo;{g.suggestedRewrite}&rdquo;
                          </p>
                        )}
                        {g.explanation && (
                          <p className="mt-0.5 text-slate-600 dark:text-slate-300">
                            {g.explanation}
                          </p>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </article>

              <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                <h2 className="mb-3 text-[15px] font-bold text-slate-900 dark:text-slate-50">
                  Unclear Descriptions
                </h2>
                <div className="flex flex-col gap-2.5">
                  {report.unclearDescriptions.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      No overly vague descriptions flagged.
                    </p>
                  ) : (
                    report.unclearDescriptions.map((u, idx) => (
                      <div
                        key={idx}
                        className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-700 dark:bg-slate-800"
                      >
                        <div className="mb-1 font-bold text-slate-900 dark:text-slate-50">
                          {u.section ? `${u.section}: ${u.issue}` : u.issue}
                        </div>
                        {u.clarificationPrompt && (
                          <p className="text-slate-600 dark:text-slate-300">
                            How to clarify: {u.clarificationPrompt}
                          </p>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </article>
            </div>

            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <h2 className="mb-3 text-[15px] font-bold text-slate-900 dark:text-slate-50">
                Improvement Suggestions &amp; Actionable Checklist
              </h2>
              <div className="flex flex-col gap-2">
                {report.improvementSuggestions.map((s, idx) => (
                  <div
                    key={idx}
                    className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-[13.5px] dark:border-slate-700 dark:bg-slate-800"
                  >
                    <span
                      className={`shrink-0 rounded border px-2 py-0.5 text-[11px] font-bold ${
                        s.priority === 'High'
                          ? 'border-red-200 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-500/15 dark:text-red-300'
                          : s.priority === 'Low'
                            ? 'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-300'
                            : 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300'
                      }`}
                    >
                      {s.priority}
                    </span>
                    <div className="text-slate-700 dark:text-slate-200">
                      <strong className="text-slate-900 dark:text-slate-50">
                        {s.area ? `${s.area}: ` : ''}
                      </strong>
                      <span>{s.recommendation}</span>
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-4 border-t border-slate-200 pt-3 dark:border-slate-800">
                <h3 className="mb-1.5 text-[13.5px] font-bold text-slate-900 dark:text-slate-50">
                  Next-Step Checklist
                </h3>
                <ol className="list-decimal space-y-1 pl-5 text-[13.5px] text-slate-700 dark:text-slate-200">
                  {report.actionableChecklist.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ol>
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
