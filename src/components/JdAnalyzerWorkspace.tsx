import React, { useEffect, useRef, useState } from 'react';
import { Briefcase, FilePlus2, Paperclip, Sparkles, Trash2, X } from 'lucide-react';
import { authFetch } from '../lib/authClient';

interface PrioritySkill {
  skill: string;
  importance: 'Core Requirement' | 'Strongly Preferred' | 'Helpful Bonus';
  category: string;
}

interface DifficultTerm {
  term: string;
  explanation: string;
}

interface LearningArea {
  topic: string;
  whyItMatters: string;
  practicalAction: string;
}

interface JdAnalysisReport {
  jobTitle: string;
  companyInfo: string;
  requiredQualifications: string[];
  technicalSkills: string[];
  softSkills: string[];
  responsibilities: string[];
  experienceRequirements: {
    level: string;
    summary: string;
    details: string[];
  };
  importantKeywords: string[];
  applicationRequirements: string[];
  prioritySkills: PrioritySkill[];
  difficultTerms: DifficultTerm[];
  resumeComparison: {
    compared: boolean;
    resumeFilename?: string;
    matchSummary: string;
    demonstratedSkills: string[];
    skillsToDevelop: string[];
    learningAreas: LearningArea[];
  };
}

interface SavedJdAnalysis {
  id: number;
  jobTitle: string;
  companyInfo: string;
  resumeCompared: boolean;
  resumeFilename: string;
  jobDescriptionExcerpt: string;
  createdAt: string;
  analysis: JdAnalysisReport;
}

interface JdAnalyzerWorkspaceProps {
  onRequestConfirm: (
    title: string,
    message: string,
    proceedLabel: string,
    onConfirm: () => void,
  ) => void;
}

export default function JdAnalyzerWorkspace({
  onRequestConfirm,
}: JdAnalyzerWorkspaceProps) {
  const [savedAnalyses, setSavedAnalyses] = useState<SavedJdAnalysis[]>([]);

  const [activeId, setActiveId] = useState<number | null>(null);
  const [jdText, setJdText] = useState('');
  const [selectedResume, setSelectedResume] = useState<File | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [banner, setBanner] = useState<{ msg: string; type: 'info' | 'error' | 'success' } | null>(
    null,
  );

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const res = await authFetch('/api/jd/analyses');
        if (!res.ok) return;
        const payload = await res.json().catch(() => ({}));
        if (Array.isArray(payload.analyses)) {
          setSavedAnalyses(payload.analyses as SavedJdAnalysis[]);
        }
      } catch {
        // Ignore transient load errors
      }
    })();
  }, []);

  const activeRecord = savedAnalyses.find((a) => a.id === activeId) ?? null;

  const validateResume = (file: File): string | null => {
    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.pdf') && !lower.endsWith('.docx')) {
      return 'Unsupported resume format. Please upload a PDF (.pdf) or DOCX (.docx) file.';
    }
    const allowedMimes = [
      'application/pdf',
      'application/x-pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/octet-stream',
      'application/zip',
    ];
    if (file.type && !allowedMimes.includes(file.type.toLowerCase())) {
      return 'Unsupported resume MIME type. Allowed formats: PDF, DOCX.';
    }
    if (file.size <= 0) return 'The selected resume file is empty.';
    if (file.size > 5 * 1024 * 1024) return 'Selected resume exceeds the 5 MB limit.';
    return null;
  };

  const handleAnalyze = async () => {
    if (isAnalyzing) return;
    const trimmed = jdText.trim();
    if (trimmed.length < 25) {
      setBanner({
        msg: 'Please paste a job description (at least 25 characters) before analyzing.',
        type: 'error',
      });
      return;
    }

    setBanner(null);
    setIsAnalyzing(true);
    try {
      let res: Response;
      if (selectedResume) {
        const fd = new FormData();
        fd.append('jobDescription', trimmed);
        fd.append('resume', selectedResume);
        res = await authFetch('/api/jd/analyze', { method: 'POST', body: fd });
      } else {
        res = await authFetch('/api/jd/analyze', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ jobDescription: trimmed }),
        });
      }

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.jdAnalysis) {
        throw new Error(data.error || `Analysis failed (HTTP ${res.status}).`);
      }

      const entry = data.jdAnalysis as SavedJdAnalysis;
      setSavedAnalyses((prev) => [entry, ...prev.slice(0, 24)]);
      setActiveId(entry.id);
      setBanner({
        msg: selectedResume
          ? 'Job description analyzed and compared against your redacted resume.'
          : 'Job description analyzed successfully.',
        type: 'success',
      });
    } catch (e) {
      setBanner({
        msg: e instanceof Error ? e.message : 'Unable to analyze job description.',
        type: 'error',
      });
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleReset = () => {
    setActiveId(null);
    setJdText('');
    setSelectedResume(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    setBanner(null);
  };

  const handleDelete = () => {
    if (!activeRecord) return;
    onRequestConfirm(
      'Delete Analysis',
      `Remove "${activeRecord.jobTitle}" from your saved job description analyses?`,
      'Delete',
      () => {
        void (async () => {
          const r = await authFetch(`/api/jd/analyses/${activeRecord.id}`, { method: 'DELETE' });
          if (r.ok) {
            setSavedAnalyses((prev) => prev.filter((item) => item.id !== activeRecord.id));
            setActiveId(null);
            setBanner({ msg: 'Saved job description analysis deleted.', type: 'success' });
          } else {
            setBanner({ msg: 'Unable to delete analysis.', type: 'error' });
          }
        })();
      },
    );
  };

  const report = activeRecord?.analysis ?? null;

  return (
    <div className="flex-1 overflow-y-auto px-5 py-6 md:px-7">
      <div className="mx-auto flex max-w-[1160px] flex-col gap-4">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-50">
              Job Description Analyzer
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Paste a job posting to break down qualifications, skills, terms, keywords, and optionally compare it with your resume.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Saved Job Description Analyses"
              value={activeId ? String(activeId) : ''}
              onChange={(e) => {
                const val = e.target.value;
                setActiveId(val ? Number(val) : null);
                setBanner(null);
              }}
              className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              <option value="">
                {savedAnalyses.length ? 'New Job Description Analysis' : 'No saved JD analyses yet'}
              </option>
              {savedAnalyses.map((item) => (
                <option key={item.id} value={String(item.id)}>
                  {item.jobTitle}
                  {item.resumeCompared ? ' (with Resume Match)' : ''}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={handleReset}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
            >
              <FilePlus2 className="h-3.5 w-3.5" />
              <span>New</span>
            </button>

            {activeRecord && (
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
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              Predefined Job Description Template Preset
            </label>
            <select
              aria-label="Predefined Job Description Template Preset"
              onChange={(e) => {
                const val = e.target.value;
                const templates: Record<string, string> = {
                  'Software Developer': 'Software Developer\nTechCorp Solutions\nWe are looking for a Software Developer to build scalable applications using Python, JavaScript, and REST APIs. Responsibilities include writing clean code, unit testing, and collaborating with cross-functional product teams. Qualifications: B.S. in Computer Science or related field, experience with Git, SQL databases, and problem-solving skills.',
                  'Web Developer': 'Web Developer\nPixelCraft Interactive\nSeeking a Web Developer to design and implement responsive web interfaces using HTML5, CSS3, JavaScript, and React. Responsibilities include front-end optimization, cross-browser compatibility testing, and API integration. Qualifications: Portfolio of web projects, familiarity with Tailwind CSS, Git, and modern build tools.',
                  'Python Developer': 'Python Developer\nDataFlow Systems\nLooking for a Python Developer to build backend services, data pipelines, and automation scripts using Flask or FastAPI and PostgreSQL. Responsibilities include API design, database modeling, and performance optimization. Qualifications: Strong Python proficiency, SQL knowledge, and understanding of software architecture.',
                  'Java Developer': 'Java Developer\nEnterprise Solutions Inc.\nWe need a Java Developer to build enterprise-grade backend applications using Spring Boot, Hibernate, and SQL. Responsibilities include building microservices, writing automated tests, and ensuring system security. Qualifications: Degree in Computer Science, 1+ years Java experience, and RESTful API design.',
                  'Data Analyst': 'Data Analyst\nMetricsIQ Global\nSeeking a Data Analyst to gather, clean, and analyze datasets using SQL, Python (Pandas), and Tableau/Excel dashboards. Responsibilities include generating stakeholder reports, tracking KPI trends, and uncovering actionable business insights. Qualifications: Strong analytical skills, SQL proficiency, and attention to detail.',
                  'Business Analyst': 'Business Analyst\nSummit Advisory Group\nLooking for a Business Analyst to bridge technical and business requirements. Responsibilities include gathering user stories, process mapping, documenting functional specs, and coordinating QA testing. Qualifications: Excellent communication, stakeholder management, and analytical problem-solving.',
                  'Frontend Developer': 'Frontend Developer\nZenith Web Labs\nWe are seeking a Frontend Developer proficient in React, TypeScript, and modern CSS/Tailwind. Responsibilities include building responsive user interfaces, optimizing page load performance, and ensuring accessibility compliance. Qualifications: Solid JavaScript/TypeScript portfolio and UI/UX awareness.',
                  'Backend Developer': 'Backend Developer\nCloudScale Infrastructure\nSeeking a Backend Developer to design robust server-side systems, REST APIs, and database schemas using Node.js/Python and PostgreSQL/MongoDB. Responsibilities include database optimization, authentication security, and scalability. Qualifications: Experience with API design and database management.',
                  'Full Stack Developer': 'Full Stack Developer\nOmniWeb Innovations\nLooking for a Full Stack Developer experienced in React frontend and Node.js/Python backend. Responsibilities include end-to-end feature development, database integration, API deployment, and code reviews. Qualifications: Full lifecycle web development experience and Git proficiency.',
                  'UI/UX Designer': 'UI/UX Designer\nCreativePulse Studio\nSeeking a UI/UX Designer to craft intuitive user experiences, wireframes, prototypes, and high-fidelity interfaces using Figma. Responsibilities include user research, usability testing, and design system maintenance. Qualifications: Strong design portfolio and user-centric methodology.',
                  'Database Administrator': 'Database Administrator\nDataGuard Corp\nLooking for a Database Administrator to manage, monitor, and optimize PostgreSQL and MySQL database instances. Responsibilities include backup recovery, query performance tuning, index management, and access security. Qualifications: Experience with SQL administration and database maintenance.',
                  'Software Tester': 'Software Tester\nQualityFirst Assurance\nSeeking a Software Tester to design and execute manual and automated test cases, verify bug fixes, and ensure software reliability. Responsibilities include test planning, bug tracking (Jira), and regression testing. Qualifications: Attention to detail and knowledge of testing methodologies.',
                  'Digital Marketing Executive': 'Digital Marketing Executive\nBrandBoost Agency\nLooking for a Digital Marketing Executive to manage SEO campaigns, social media marketing, Google Analytics, and content outreach. Responsibilities include tracking conversion metrics, keyword research, and campaign optimization. Qualifications: Digital marketing background and strong written communication.',
                  'HR Executive': 'HR Executive\nTalentSphere Solutions\nSeeking an HR Executive to assist with recruitment, onboarding, employee relations, and HR compliance. Responsibilities include resume screening, interview coordination, and maintaining personnel records. Qualifications: Strong interpersonal skills and organizational proficiency.',
                  'Accountant': 'Accountant\nLedgerCraft Financial\nWe need an Accountant to handle bookkeeping, accounts payable/receivable, financial reporting, and tax preparation using accounting software. Responsibilities include ledger reconciliation and financial audit support. Qualifications: Degree in Accounting or Finance and strong spreadsheet skills.',
                  'IT Support Specialist': 'IT Support Specialist\nHelpDesk Pros\nSeeking an IT Support Specialist to troubleshoot hardware, software, network connectivity, and user account issues. Responsibilities include ticketing system management, workstation setup, and IT security compliance. Qualifications: Problem-solving ability and customer service orientation.',
                };
                if (templates[val]) {
                  setJdText(templates[val]);
                }
              }}
              defaultValue=""
              className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-normal text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              <option value="" disabled>Select from 16 predefined job description templates...</option>
              {[
                'Software Developer',
                'Web Developer',
                'Python Developer',
                'Java Developer',
                'Data Analyst',
                'Business Analyst',
                'Frontend Developer',
                'Backend Developer',
                'Full Stack Developer',
                'UI/UX Designer',
                'Database Administrator',
                'Software Tester',
                'Digital Marketing Executive',
                'HR Executive',
                'Accountant',
                'IT Support Specialist',
              ].map((role) => (
                <option key={role} value={role}>{role} Template</option>
              ))}
            </select>
          </div>

          <div className="flex items-center justify-between">
            <label
              htmlFor="reactJdInput"
              className="text-xs font-semibold text-slate-700 dark:text-slate-200"
            >
              Paste Job Description *
            </label>
            <span className="text-xs text-slate-500 dark:text-slate-400">Minimum 25 characters</span>
          </div>

          <textarea
            id="reactJdInput"
            rows={6}
            value={jdText}
            onChange={(e) => setJdText(e.target.value)}
            placeholder="Paste the full job description including role title, company overview, qualifications, skills, responsibilities, and application instructions..."
            className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-3 dark:border-slate-700 dark:bg-slate-950">
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.docx"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const err = validateResume(file);
                if (err) {
                  setSelectedResume(null);
                  e.target.value = '';
                  setBanner({ msg: err, type: 'error' });
                  return;
                }
                setBanner(null);
                setSelectedResume(file);
              }}
            />
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Compare With Your Resume (Optional)
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Upload a PDF or DOCX resume (max 5 MB) to highlight demonstrated skills, skills to develop, and learning areas.
              </p>
            </div>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
            >
              <Paperclip className="h-3.5 w-3.5" />
              <span>Attach Resume (PDF/DOCX)</span>
            </button>
          </div>

          {selectedResume && (
            <div className="flex items-center justify-between gap-3 rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs dark:border-blue-500/35 dark:bg-blue-500/15">
              <div>
                <strong className="text-slate-900 dark:text-slate-100">{selectedResume.name}</strong>
                <span className="ml-2 text-slate-600 dark:text-slate-300">
                  ({Math.max(1, Math.round(selectedResume.size / 1024))} KB · PII masked before comparison)
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedResume(null);
                  if (fileInputRef.current) fileInputRef.current.value = '';
                }}
                className="inline-flex items-center gap-1 font-semibold text-blue-700 dark:text-blue-400"
              >
                <X className="h-3.5 w-3.5" />
                <span>Remove</span>
              </button>
            </div>
          )}

          <div>
            <button
              type="button"
              disabled={isAnalyzing}
              onClick={handleAnalyze}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              <Sparkles className="h-4 w-4" />
              <span>{isAnalyzing ? 'Analyzing Job Description...' : 'Analyze Job Description'}</span>
            </button>
          </div>
        </section>

        {!report ? (
          <div className="rounded-xl border border-slate-200 bg-white p-7 text-center dark:border-slate-800 dark:bg-slate-900">
            <div className="mx-auto mb-2.5 flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-400">
              <Briefcase className="h-5 w-5" />
            </div>
            <h2 className="mb-1 text-base font-bold text-slate-900 dark:text-slate-50">
              Decode Any Job Posting in Seconds
            </h2>
            <p className="mx-auto max-w-[600px] text-sm text-slate-600 dark:text-slate-300">
              Paste a job description above to inspect job title, company details, qualifications, technical and soft skills, responsibilities, experience rules, keywords, application steps, and plain-English jargon explanations.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {/* Overview */}
            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="mb-1 font-mono text-xs text-slate-500 dark:text-slate-400">
                    Analyzed {activeRecord?.createdAt}
                    {report.resumeComparison.compared && report.resumeComparison.resumeFilename
                      ? ` · Compared with ${report.resumeComparison.resumeFilename}`
                      : ''}
                  </p>
                  <h2 className="text-xl font-bold text-slate-900 dark:text-slate-50">
                    {report.jobTitle}
                  </h2>
                </div>
                <span className="rounded-md border border-slate-200 bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                  {report.experienceRequirements?.level || 'Level Not Specified'}
                </span>
              </div>
              <div className="mt-3">
                <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Company Information Mentioned
                </h3>
                <p className="mt-1 text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                  {report.companyInfo}
                </p>
              </div>
            </section>

            {/* Resume Comparison & Learning Areas */}
            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-50">
                Resume Match &amp; Learning Suggestions
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                {report.resumeComparison.matchSummary}
              </p>

              {report.resumeComparison.compared && (
                <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div>
                    <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
                      Skills You Already Demonstrate
                    </h3>
                    <div className="flex flex-wrap gap-1.5">
                      {report.resumeComparison.demonstratedSkills.length > 0 ? (
                        report.resumeComparison.demonstratedSkills.map((s, i) => (
                          <span
                            key={i}
                            className="rounded border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-300"
                          >
                            {s}
                          </span>
                        ))
                      ) : (
                        <p className="text-xs text-slate-500">No directly matching skills detected.</p>
                      )}
                    </div>
                  </div>

                  <div>
                    <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-amber-700 dark:text-amber-400">
                      Skills to Develop
                    </h3>
                    <div className="flex flex-wrap gap-1.5">
                      {report.resumeComparison.skillsToDevelop.length > 0 ? (
                        report.resumeComparison.skillsToDevelop.map((s, i) => (
                          <span
                            key={i}
                            className="rounded border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800 dark:border-amber-500/35 dark:bg-amber-500/15 dark:text-amber-300"
                          >
                            {s}
                          </span>
                        ))
                      ) : (
                        <p className="text-xs text-slate-500">No major missing skills flagged.</p>
                      )}
                    </div>
                  </div>
                </div>
              )}

              <div className="mt-4 border-t border-slate-200 pt-3.5 dark:border-slate-800">
                <h3 className="mb-2 text-sm font-bold text-slate-900 dark:text-slate-100">
                  Suggested Learning Areas
                </h3>
                <div className="flex flex-col gap-2.5">
                  {(report.resumeComparison.learningAreas || []).map((area, idx) => (
                    <div
                      key={idx}
                      className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950"
                    >
                      <p className="text-sm font-bold text-slate-900 dark:text-slate-50">
                        {area.topic}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                        Why it matters: {area.whyItMatters}
                      </p>
                      <p className="mt-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                        Suggested focus: {area.practicalAction}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            {/* Priority Skills + Tech/Soft/Keywords */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                <h2 className="mb-3 text-base font-bold text-slate-900 dark:text-slate-50">
                  Important / Priority Skills
                </h2>
                <div className="flex flex-col gap-2">
                  {(report.prioritySkills || []).map((ps, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-950"
                    >
                      <div>
                        <strong className="text-slate-900 dark:text-slate-50">{ps.skill}</strong>
                        <span className="ml-1.5 text-slate-500 dark:text-slate-400">
                          · {ps.category}
                        </span>
                      </div>
                      <span
                        className={`shrink-0 rounded px-2 py-0.5 text-[11px] font-bold ${
                          ps.importance === 'Core Requirement'
                            ? 'bg-red-100 text-red-700 dark:bg-red-500/20 dark:text-red-300'
                            : ps.importance === 'Strongly Preferred'
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                              : 'bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300'
                        }`}
                      >
                        {ps.importance}
                      </span>
                    </div>
                  ))}
                </div>
              </section>

              <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                <h2 className="mb-3 text-base font-bold text-slate-900 dark:text-slate-50">
                  Technical Skills, Soft Skills &amp; Keywords
                </h2>
                <div className="flex flex-col gap-3">
                  <div>
                    <h3 className="mb-1.5 text-xs font-bold text-slate-600 dark:text-slate-300">
                      Technical Skills
                    </h3>
                    <div className="flex flex-wrap gap-1.5">
                      {(report.technicalSkills || []).map((s, i) => (
                        <span
                          key={i}
                          className="rounded border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-800 dark:border-blue-500/35 dark:bg-blue-500/15 dark:text-blue-300"
                        >
                          {s}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div>
                    <h3 className="mb-1.5 text-xs font-bold text-slate-600 dark:text-slate-300">
                      Soft Skills
                    </h3>
                    <div className="flex flex-wrap gap-1.5">
                      {(report.softSkills || []).map((s, i) => (
                        <span
                          key={i}
                          className="rounded border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        >
                          {s}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div>
                    <h3 className="mb-1.5 text-xs font-bold text-slate-600 dark:text-slate-300">
                      Important Keywords
                    </h3>
                    <div className="flex flex-wrap gap-1.5">
                      {(report.importantKeywords || []).map((k, i) => (
                        <span
                          key={i}
                          className="rounded border border-slate-200 bg-slate-50 px-2.5 py-0.5 font-mono text-[11px] font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                        >
                          {k}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </section>
            </div>

            {/* Qualifications, Responsibilities, Experience, Application */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                <h2 className="mb-2.5 text-base font-bold text-slate-900 dark:text-slate-50">
                  Required Qualifications
                </h2>
                <ul className="list-disc space-y-1.5 pl-5 text-sm text-slate-700 dark:text-slate-300">
                  {(report.requiredQualifications || []).map((q, i) => (
                    <li key={i}>{q}</li>
                  ))}
                </ul>
              </section>

              <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                <h2 className="mb-2.5 text-base font-bold text-slate-900 dark:text-slate-50">
                  Key Responsibilities
                </h2>
                <ul className="list-disc space-y-1.5 pl-5 text-sm text-slate-700 dark:text-slate-300">
                  {(report.responsibilities || []).map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              </section>

              <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                <h2 className="mb-2 text-base font-bold text-slate-900 dark:text-slate-50">
                  Experience Requirements
                </h2>
                <p className="mb-2 text-xs font-medium text-slate-600 dark:text-slate-300">
                  {report.experienceRequirements?.summary}
                </p>
                <ul className="list-disc space-y-1.5 pl-5 text-sm text-slate-700 dark:text-slate-300">
                  {(report.experienceRequirements?.details || []).map((d, i) => (
                    <li key={i}>{d}</li>
                  ))}
                </ul>
              </section>

              <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                <h2 className="mb-2.5 text-base font-bold text-slate-900 dark:text-slate-50">
                  Application Requirements
                </h2>
                <ul className="list-disc space-y-1.5 pl-5 text-sm text-slate-700 dark:text-slate-300">
                  {(report.applicationRequirements || []).map((a, i) => (
                    <li key={i}>{a}</li>
                  ))}
                </ul>
              </section>
            </div>

            {/* Difficult Job Terms Explained */}
            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-50">
                Difficult Job-Related Terms Explained
              </h2>
              <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
                Plain-English explanations for acronyms and domain terminology found in this posting.
              </p>
              <div className="flex flex-col gap-2.5">
                {(report.difficultTerms || []).map((t, idx) => (
                  <div
                    key={idx}
                    className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950"
                  >
                    <p className="text-sm font-bold text-slate-900 dark:text-slate-50">{t.term}</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      {t.explanation}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
