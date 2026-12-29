import React, { useEffect, useState } from 'react';
import { Check, Copy, Download, FilePlus2, Save, Sparkles, Trash2 } from 'lucide-react';
import { authFetch } from '../lib/authClient';

interface SavedCoverLetter {
  id: number;
  title: string;
  applicantName: string;
  applicantEmail: string;
  applicantPhone: string;
  applicantLocation: string;
  recipientName: string;
  jobPosition: string;
  companyName: string;
  tone: 'formal' | 'confident' | 'concise';
  jobDescription: string;
  education: string;
  skills: string;
  projects: string;
  experience: string;
  letterText: string;
  requirementHighlights: string[];
  updatedAt: string;
}

interface CoverLetterWorkspaceProps {
  onRequestConfirm: (
    title: string,
    message: string,
    proceedLabel: string,
    onConfirm: () => void,
  ) => void;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const emptyForm = (): Omit<SavedCoverLetter, 'id' | 'updatedAt'> => ({
  title: '',
  applicantName: '',
  applicantEmail: '',
  applicantPhone: '',
  applicantLocation: '',
  recipientName: 'Hiring Manager',
  jobPosition: '',
  companyName: '',
  tone: 'formal',
  jobDescription: '',
  education: '',
  skills: '',
  projects: '',
  experience: '',
  letterText: '',
  requirementHighlights: [],
});

export default function CoverLetterWorkspace({
  onRequestConfirm,
}: CoverLetterWorkspaceProps) {
  const [savedLetters, setSavedLetters] = useState<SavedCoverLetter[]>([]);

  const [activeId, setActiveId] = useState<number | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [banner, setBanner] = useState<{ msg: string; type: 'info' | 'error' | 'success' } | null>(
    null,
  );

  const mapServerLetter = (raw: Record<string, unknown>): SavedCoverLetter => {
    const d = (raw.data && typeof raw.data === 'object' ? raw.data : {}) as Record<string, unknown>;
    const toneRaw = String(d.tone || 'formal');
    const tone: 'formal' | 'confident' | 'concise' =
      toneRaw === 'confident' || toneRaw === 'concise' ? toneRaw : 'formal';
    return {
      id: Number(raw.id),
      title: String(raw.title || 'Saved Cover Letter'),
      applicantName: String(raw.applicantName || d.applicantName || ''),
      applicantEmail: String(d.applicantEmail || ''),
      applicantPhone: String(d.applicantPhone || ''),
      applicantLocation: String(d.applicantLocation || ''),
      recipientName: String(d.recipientName || 'Hiring Manager'),
      jobPosition: String(raw.jobPosition || d.jobPosition || ''),
      companyName: String(raw.companyName || d.companyName || ''),
      tone,
      jobDescription: String(d.jobDescription || ''),
      education: String(d.education || ''),
      skills: String(d.skills || ''),
      projects: String(d.projects || ''),
      experience: String(d.experience || ''),
      letterText: String(raw.letterText || ''),
      requirementHighlights: Array.isArray(raw.requirementHighlights)
        ? (raw.requirementHighlights as string[])
        : [],
      updatedAt: String(raw.updated_at || '').replace('T', ' ').slice(0, 16),
    };
  };

  useEffect(() => {
    void (async () => {
      try {
        const res = await authFetch('/api/cover-letters');
        if (!res.ok) return;
        const payload = await res.json().catch(() => ({}));
        const rows = Array.isArray(payload.coverLetters)
          ? (payload.coverLetters as Array<Record<string, unknown>>)
          : [];
        setSavedLetters(rows.map(mapServerLetter));
      } catch {
        // Keep empty on transient error
      }
    })();
  }, []);

  const wordCount = form.letterText.trim()
    ? form.letterText.trim().split(/\s+/).filter(Boolean).length
    : 0;

  const validateInputs = (requireLetter = false): string | null => {
    if (!form.applicantName.trim()) return 'Applicant name is required.';
    if (!form.jobPosition.trim()) return 'Job position is required.';
    if (!form.companyName.trim()) return 'Company name is required.';
    if (!form.jobDescription.trim() || form.jobDescription.trim().length < 15) {
      return 'Please provide the job description (at least 15 characters) so the cover letter can be tailored accurately.';
    }
    if (form.applicantEmail.trim() && !EMAIL_RE.test(form.applicantEmail.trim())) {
      return 'Please enter a valid applicant email address.';
    }
    if (requireLetter && !form.letterText.trim()) {
      return 'Please generate or enter cover letter content before downloading PDF.';
    }
    return null;
  };

  const handleGenerate = async () => {
    if (isGenerating) return;
    const err = validateInputs(false);
    if (err) {
      setBanner({ msg: err, type: 'error' });
      return;
    }

    setBanner(null);
    setIsGenerating(true);
    try {
      const res = await authFetch('/api/cover-letters/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.generated) {
        throw new Error(data.error || `Generation failed (HTTP ${res.status}).`);
      }

      const gen = data.generated;
      setForm((prev) => ({
        ...prev,
        title: prev.title.trim() || `${prev.jobPosition.trim()} — ${prev.companyName.trim()}`,
        letterText: String(gen.letterText || ''),
        requirementHighlights: Array.isArray(gen.requirementHighlights)
          ? gen.requirementHighlights
          : [],
      }));
      setBanner({
        msg: 'Cover letter generated strictly from your background and job description. Edit freely before copying or exporting.',
        type: 'success',
      });
    } catch (e) {
      setBanner({
        msg: e instanceof Error ? e.message : 'Unable to generate cover letter.',
        type: 'error',
      });
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSave = async () => {
    const err = validateInputs(false);
    if (err) {
      setBanner({ msg: err, type: 'error' });
      return;
    }

    const resolvedTitle =
      form.title.trim() || `${form.jobPosition.trim()} — ${form.companyName.trim()}`;
    setBanner(null);
    try {
      const isUpdate = activeId !== null;
      const res = await authFetch(isUpdate ? `/api/cover-letters/${activeId}` : '/api/cover-letters', {
        method: isUpdate ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, title: resolvedTitle }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.coverLetter) {
        throw new Error(data.error || 'Unable to save cover letter.');
      }
      const mapped = mapServerLetter(data.coverLetter as Record<string, unknown>);
      setSavedLetters((prev) =>
        isUpdate ? prev.map((item) => (item.id === mapped.id ? mapped : item)) : [mapped, ...prev],
      );
      setActiveId(mapped.id);
      setForm((prev) => ({ ...prev, title: mapped.title }));
      setBanner({ msg: `${isUpdate ? 'Updated' : 'Saved'} "${mapped.title}".`, type: 'success' });
    } catch (e) {
      setBanner({
        msg: e instanceof Error ? e.message : 'Unable to save cover letter.',
        type: 'error',
      });
    }
  };

  const handleLoad = (idStr: string) => {
    if (!idStr) {
      setActiveId(null);
      setForm(emptyForm());
      setBanner(null);
      return;
    }
    const target = savedLetters.find((item) => item.id === Number(idStr));
    if (!target) return;
    setActiveId(target.id);
    setForm({
      title: target.title,
      applicantName: target.applicantName,
      applicantEmail: target.applicantEmail,
      applicantPhone: target.applicantPhone,
      applicantLocation: target.applicantLocation,
      recipientName: target.recipientName,
      jobPosition: target.jobPosition,
      companyName: target.companyName,
      tone: target.tone,
      jobDescription: target.jobDescription,
      education: target.education,
      skills: target.skills,
      projects: target.projects,
      experience: target.experience,
      letterText: target.letterText,
      requirementHighlights: target.requirementHighlights || [],
    });
    setBanner({ msg: `Loaded "${target.title}".`, type: 'success' });
  };

  const handleDelete = () => {
    if (!activeId) return;
    const target = savedLetters.find((item) => item.id === activeId);
    const label = target?.title || 'this cover letter';
    onRequestConfirm(
      'Delete Cover Letter',
      `Remove "${label}" from your saved cover letters?`,
      'Delete',
      () => {
        void (async () => {
          const r = await authFetch(`/api/cover-letters/${activeId}`, { method: 'DELETE' });
          if (r.ok) {
            setSavedLetters((prev) => prev.filter((item) => item.id !== activeId));
            setActiveId(null);
            setForm(emptyForm());
            setBanner({ msg: 'Saved cover letter deleted.', type: 'success' });
          } else {
            setBanner({ msg: 'Unable to delete cover letter.', type: 'error' });
          }
        })();
      },
    );
  };

  const handleCopy = async () => {
    const text = form.letterText.trim();
    if (!text) return;
    let ok = false;
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try {
        await navigator.clipboard.writeText(text);
        ok = true;
      } catch {
        ok = false;
      }
    }
    if (!ok) {
      const temp = document.createElement('textarea');
      temp.value = text;
      temp.setAttribute('readonly', '');
      temp.style.position = 'fixed';
      temp.style.left = '-9999px';
      document.body.appendChild(temp);
      temp.select();
      try {
        ok = document.execCommand('copy');
      } catch {
        ok = false;
      }
      document.body.removeChild(temp);
    }

    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
      setBanner({ msg: 'Cover letter copied to clipboard.', type: 'success' });
    } else {
      setBanner({
        msg: 'Unable to access clipboard automatically. Please select and copy from the editor.',
        type: 'error',
      });
    }
  };

  const handleDownloadPdf = async () => {
    if (isExporting) return;
    const err = validateInputs(true);
    if (err) {
      setBanner({ msg: err, type: 'error' });
      return;
    }

    setBanner(null);
    setIsExporting(true);
    try {
      const res = await authFetch('/api/cover-letters/pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || `PDF export failed (HTTP ${res.status}).`);
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const safeName = `${form.applicantName}_${form.companyName}`
        .replace(/[^A-Za-z0-9_-]+/g, '_')
        .replace(/^_+|_+$/g, '');
      const a = document.createElement('a');
      a.href = url;
      a.download = `${safeName || 'JobNova'}_Cover_Letter.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setBanner({ msg: 'Cover letter PDF downloaded.', type: 'success' });
    } catch (e) {
      setBanner({
        msg: e instanceof Error ? e.message : 'Unable to generate PDF.',
        type: 'error',
      });
    } finally {
      setIsExporting(false);
    }
  };

  const previewBlocks = (() => {
    const raw = form.letterText.replace(/\r\n/g, '\n').trim();
    if (!raw) return [];
    const blocks = raw
      .split(/\n\s*\n/)
      .map((b) => b.trim())
      .filter(Boolean);
    if (blocks.length > 1) {
      const firstLine = blocks[0].split('\n')[0]?.trim().toLowerCase() || '';
      if (form.applicantName.trim() && firstLine === form.applicantName.trim().toLowerCase()) {
        blocks.shift();
      }
    }
    return blocks;
  })();

  const contactLine = [form.applicantEmail, form.applicantPhone, form.applicantLocation]
    .map((v) => v.trim())
    .filter(Boolean)
    .join('  |  ');

  return (
    <div className="flex-1 overflow-y-auto px-5 py-6 md:px-7">
      <div className="mx-auto flex max-w-[1360px] flex-col gap-4">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-50">
              Cover Letter Generator
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Craft a tailored, factual business cover letter aligned to a target job description — edit freely, copy, and export as PDF.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Saved Cover Letters"
              value={activeId ? String(activeId) : ''}
              onChange={(e) => handleLoad(e.target.value)}
              className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              <option value="">Unsaved Draft</option>
              {savedLetters.map((item) => (
                <option key={item.id} value={String(item.id)}>
                  {item.title} ({item.companyName})
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => handleLoad('')}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
            >
              <FilePlus2 className="h-3.5 w-3.5" />
              <span>New</span>
            </button>

            <button
              type="button"
              onClick={handleSave}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
            >
              <Save className="h-3.5 w-3.5" />
              <span>Save Letter</span>
            </button>

            {activeId && (
              <button
                type="button"
                onClick={handleDelete}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-red-600 hover:border-red-500 hover:bg-red-50 dark:border-slate-700 dark:bg-slate-800 dark:text-red-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Delete</span>
              </button>
            )}

            <button
              type="button"
              disabled={isGenerating}
              onClick={handleGenerate}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>{isGenerating ? 'Generating...' : 'Generate Cover Letter'}</span>
            </button>

            <button
              type="button"
              disabled={!form.letterText.trim()}
              onClick={handleCopy}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copied ? 'Copied!' : 'Copy Content'}</span>
            </button>

            <button
              type="button"
              disabled={!form.letterText.trim() || isExporting || isGenerating}
              onClick={handleDownloadPdf}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{isExporting ? 'Exporting...' : 'Download PDF'}</span>
            </button>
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

        <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-2">
          {/* Left Pane: Inputs & Editor */}
          <div className="flex flex-col gap-4">
            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-3.5 flex items-center justify-between">
                <h2 className="text-[15.5px] font-bold text-slate-900 dark:text-slate-50">
                  Applicant &amp; Target Role
                </h2>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Fields marked * are required
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  <span>Applicant Name *</span>
                  <input
                    type="text"
                    value={form.applicantName}
                    onChange={(e) => setForm((p) => ({ ...p, applicantName: e.target.value }))}
                    placeholder="e.g., Priya Nair"
                    className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-normal text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </label>

                <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600 dark:text-slate-300 sm:col-span-2">
                  <span>Predefined Job Role Preset</span>
                  <select
                    aria-label="Predefined Job Role Preset"
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val) setForm((p) => ({ ...p, jobPosition: val }));
                    }}
                    defaultValue=""
                    className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-normal text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value="" disabled>Select from 18 professional job roles...</option>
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
                      'Network Administrator',
                      'Software Tester',
                      'Digital Marketing Executive',
                      'HR Executive',
                      'Accountant',
                      'Customer Support Executive',
                      'IT Support Specialist',
                    ].map((role) => (
                      <option key={role} value={role}>{role}</option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600 dark:text-slate-300 sm:col-span-2">
                  <span>Job Position *</span>
                  <input
                    type="text"
                    value={form.jobPosition}
                    onChange={(e) => setForm((p) => ({ ...p, jobPosition: e.target.value }))}
                    placeholder="e.g., Junior Software Engineer"
                    className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-normal text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </label>

                <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  <span>Company Name *</span>
                  <input
                    type="text"
                    value={form.companyName}
                    onChange={(e) => setForm((p) => ({ ...p, companyName: e.target.value }))}
                    placeholder="e.g., Northstar Systems"
                    className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-normal text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </label>

                <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  <span>Recipient / Hiring Manager</span>
                  <input
                    type="text"
                    value={form.recipientName}
                    onChange={(e) => setForm((p) => ({ ...p, recipientName: e.target.value }))}
                    placeholder="Hiring Manager"
                    className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-normal text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </label>

                <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  <span>Email (Optional)</span>
                  <input
                    type="email"
                    value={form.applicantEmail}
                    onChange={(e) => setForm((p) => ({ ...p, applicantEmail: e.target.value }))}
                    placeholder="priya@example.com"
                    className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-normal text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </label>

                <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  <span>Phone (Optional)</span>
                  <input
                    type="tel"
                    value={form.applicantPhone}
                    onChange={(e) => setForm((p) => ({ ...p, applicantPhone: e.target.value }))}
                    placeholder="+1 (555) 234-5678"
                    className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-normal text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </label>

                <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  <span>Location (Optional)</span>
                  <input
                    type="text"
                    value={form.applicantLocation}
                    onChange={(e) => setForm((p) => ({ ...p, applicantLocation: e.target.value }))}
                    placeholder="Boston, MA"
                    className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-normal text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </label>

                <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  <span>Writing Tone</span>
                  <select
                    value={form.tone}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        tone: e.target.value as 'formal' | 'confident' | 'concise',
                      }))
                    }
                    className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-normal text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value="formal">Formal &amp; Classic</option>
                    <option value="confident">Confident &amp; Achievement-Focused</option>
                    <option value="concise">Concise &amp; Direct</option>
                  </select>
                </label>

                <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600 dark:text-slate-300 sm:col-span-2">
                  <span>Saved Draft Title (Optional)</span>
                  <input
                    type="text"
                    value={form.title}
                    onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                    placeholder="Defaults to Position — Company"
                    className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-normal text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </label>
              </div>
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-2.5 flex items-center justify-between">
                <h2 className="text-[15.5px] font-bold text-slate-900 dark:text-slate-50">
                  Job Description *
                </h2>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Used directly to align requirements
                </span>
              </div>
              <textarea
                rows={4}
                aria-label="Job Description"
                value={form.jobDescription}
                onChange={(e) => setForm((p) => ({ ...p, jobDescription: e.target.value }))}
                placeholder="Paste the job responsibilities, required skills, and qualifications here..."
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-[15.5px] font-bold text-slate-900 dark:text-slate-50">
                  Your Background
                </h2>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Only provided facts are used
                </span>
              </div>

              <div className="flex flex-col gap-3">
                <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  <span>Educational Background</span>
                  <textarea
                    rows={2}
                    value={form.education}
                    onChange={(e) => setForm((p) => ({ ...p, education: e.target.value }))}
                    placeholder="e.g., B.S. in Computer Science, State University (2025)"
                    className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-normal text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </label>

                <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  <span>Skills</span>
                  <textarea
                    rows={2}
                    value={form.skills}
                    onChange={(e) => setForm((p) => ({ ...p, skills: e.target.value }))}
                    placeholder="e.g., Python, Flask, SQL, JavaScript, REST APIs, Git"
                    className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-normal text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </label>

                <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  <span>Relevant Projects</span>
                  <textarea
                    rows={3}
                    value={form.projects}
                    onChange={(e) => setForm((p) => ({ ...p, projects: e.target.value }))}
                    placeholder="e.g., Campus Scheduler Web App — REST API and SQLite database"
                    className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-normal text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </label>

                <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  <span>Experience (If Applicable)</span>
                  <textarea
                    rows={2}
                    value={form.experience}
                    onChange={(e) => setForm((p) => ({ ...p, experience: e.target.value }))}
                    placeholder="Leave blank if you are a fresher/student with no prior formal work experience."
                    className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-normal text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </label>
              </div>
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-[15.5px] font-bold text-slate-900 dark:text-slate-50">
                    Edit Cover Letter Text
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Edits here update the formatted preview and PDF export immediately.
                  </p>
                </div>
                <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                  {wordCount} word{wordCount === 1 ? '' : 's'}
                </span>
              </div>

              {form.requirementHighlights.length > 0 && (
                <div className="mb-3 rounded-lg border border-blue-200 bg-blue-50/70 p-3 dark:border-blue-500/30 dark:bg-blue-500/10">
                  <p className="mb-2 text-xs font-bold text-blue-700 dark:text-blue-400">
                    Matched Job Requirements:
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {form.requirementHighlights.map((item, idx) => (
                      <span
                        key={idx}
                        className="rounded border border-blue-200 bg-white px-2 py-0.5 text-xs font-medium text-slate-800 dark:border-blue-500/30 dark:bg-slate-900 dark:text-slate-200"
                      >
                        {item}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <textarea
                rows={13}
                aria-label="Editable cover letter text"
                value={form.letterText}
                onChange={(e) => setForm((p) => ({ ...p, letterText: e.target.value }))}
                placeholder="Click Generate Cover Letter above or write/edit your business letter here..."
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2.5 text-sm leading-relaxed text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </section>
          </div>

          {/* Right Pane: Live Formatted Business Letter Sheet */}
          <div className="xl:sticky xl:top-4">
            <div className="mb-3 flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-2.5 dark:border-slate-800 dark:bg-slate-900">
              <span className="text-xs font-semibold text-blue-700 dark:text-blue-400">
                Live Formatted Business Letter
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                ATS-clean 1-page layout
              </span>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-100 p-4 dark:border-slate-800 dark:bg-slate-950">
              <article
                aria-label="Live cover letter preview"
                className="min-h-[720px] rounded bg-white p-9 font-serif text-[13.5px] leading-relaxed text-slate-900 shadow-md"
              >
                <div className="mb-5 border-b-2 border-blue-700 pb-3">
                  <h2 className="font-sans text-xl font-extrabold text-slate-900">
                    {form.applicantName.trim() || 'Your Full Name'}
                  </h2>
                  {contactLine && (
                    <p className="mt-0.5 font-sans text-xs text-slate-600">{contactLine}</p>
                  )}
                </div>

                {previewBlocks.length === 0 ? (
                  <div className="pt-2">
                    <p className="mb-3 font-sans text-sm font-bold text-blue-700">
                      {form.jobPosition.trim() && form.companyName.trim()
                        ? `Re: Application for ${form.jobPosition.trim()} at ${form.companyName.trim()}`
                        : 'Re: Job Application Cover Letter Preview'}
                    </p>
                    <p className="font-sans text-sm leading-relaxed text-slate-500">
                      Fill in your details and target job description on the left, then click
                      Generate Cover Letter. Your tailored letter will appear here and can be
                      freely edited before copying or downloading as PDF.
                    </p>
                  </div>
                ) : (
                  <div className="flex flex-col gap-3.5">
                    {previewBlocks.map((block, idx) => {
                      const isSubject = block.trim().toLowerCase().startsWith('re:');
                      return (
                        <p
                          key={idx}
                          className={
                            isSubject
                              ? 'font-sans text-[13.5px] font-bold text-blue-700'
                              : 'whitespace-pre-line text-slate-800'
                          }
                        >
                          {block}
                        </p>
                      );
                    })}
                  </div>
                )}
              </article>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
