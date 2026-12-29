import React, { useEffect, useState } from 'react';
import { Download, Plus, Sparkles, Trash2 } from 'lucide-react';
import { authFetch } from '../lib/authClient';

export type ResumeType = 'fresher' | 'student' | 'experienced' | 'internship' | 'technical';
export type TemplateId = 'modern-professional' | 'minimal-clean' | 'technical-resume';

export interface EducationItem {
  degree: string;
  institution: string;
  university: string;
  graduationYear: string;
  score: string;
}

export interface ProjectItem {
  title: string;
  description: string;
  technologies: string;
  responsibilities: string;
  outcomes: string;
}

export interface ExperienceItem {
  entryType: 'internship' | 'experience';
  organization: string;
  jobTitle: string;
  duration: string;
  responsibilities: string;
  achievements: string;
}

export interface CertificationItem {
  name: string;
  issuer: string;
  year: string;
}

export interface AchievementItem {
  title: string;
  description: string;
}

export interface ResumeData {
  title: string;
  resumeType: ResumeType;
  templateId: TemplateId;
  personal: {
    fullName: string;
    email: string;
    phone: string;
    location: string;
    linkedin: string;
    github: string;
    portfolio: string;
    objective: string;
  };
  education: EducationItem[];
  skills: {
    programmingLanguages: string[];
    technicalSkills: string[];
    devTools: string[];
    databases: string[];
    softSkills: string[];
  };
  projects: ProjectItem[];
  experience: ExperienceItem[];
  certifications: CertificationItem[];
  achievements: AchievementItem[];
}

interface GeneratedResume {
  careerObjective?: string;
  education?: EducationItem[];
  skills?: ResumeData['skills'];
  projects?: Array<{ title: string; summary: string; technologies: string; bullets: string[] }>;
  experience?: Array<{
    entryType: string;
    organization: string;
    jobTitle: string;
    duration: string;
    bullets: string[];
  }>;
  certifications?: CertificationItem[];
  achievements?: AchievementItem[];
  improvementNotes?: string[];
}

interface SavedResumeRecord {
  id: number;
  title: string;
  updatedAt: string;
  data: ResumeData;
  generated: GeneratedResume | null;
}

const SKILL_GROUPS: Array<{ key: keyof ResumeData['skills']; label: string; placeholder: string }> = [
  { key: 'programmingLanguages', label: 'Programming Languages', placeholder: 'Python, Java, JS' },
  { key: 'technicalSkills', label: 'Technical Skills', placeholder: 'REST APIs, React, DSA' },
  { key: 'devTools', label: 'Development Tools', placeholder: 'Git, Docker, VS Code' },
  { key: 'databases', label: 'Databases', placeholder: 'SQLite, PostgreSQL' },
  { key: 'softSkills', label: 'Soft Skills', placeholder: 'Communication, Teamwork' },
];

function createEmptyResume(): ResumeData {
  return {
    title: '',
    resumeType: 'fresher',
    templateId: 'modern-professional',
    personal: {
      fullName: '',
      email: '',
      phone: '',
      location: '',
      linkedin: '',
      github: '',
      portfolio: '',
      objective: '',
    },
    education: [],
    skills: {
      programmingLanguages: [],
      technicalSkills: [],
      devTools: [],
      databases: [],
      softSkills: [],
    },
    projects: [],
    experience: [],
    certifications: [],
    achievements: [],
  };
}

function isSafeHttpUrl(url: string): boolean {
  try {
    const u = new URL(url.trim());
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

export default function ResumeBuilderWorkspace({
  onRequestConfirm,
}: {
  onRequestConfirm: (title: string, message: string, proceedLabel: string, onConfirm: () => void) => void;
}) {
  const [savedResumes, setSavedResumes] = useState<SavedResumeRecord[]>([]);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [data, setData] = useState<ResumeData>(createEmptyResume);
  const [generated, setGenerated] = useState<GeneratedResume | null>(null);
  const [skillDrafts, setSkillDrafts] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState<{ text: string; type: 'info' | 'error' | 'success' } | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  const loadSavedResumes = async () => {
    try {
      const res = await authFetch('/api/resumes');
      if (!res.ok) return;
      const payload = await res.json().catch(() => ({}));
      const rows = Array.isArray(payload.resumes) ? (payload.resumes as Array<Record<string, unknown>>) : [];
      setSavedResumes(
        rows.map((r) => ({
          id: Number(r.id),
          title: String(r.title || 'Saved Resume'),
          updatedAt: String(r.updated_at || '').replace('T', ' ').slice(0, 16),
          data: (r.data as ResumeData) || createEmptyResume(),
          generated: (r.generated as GeneratedResume | null) || null,
        })),
      );
    } catch {
      // Keep current list on transient failure
    }
  };

  useEffect(() => {
    void loadSavedResumes();
  }, []);

  const validateForm = (): string | null => {
    if (!data.personal.fullName.trim()) return 'Please enter your Full Name before continuing.';
    if (!data.personal.email.trim() || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(data.personal.email.trim())) {
      return 'Please enter a valid Email Address before continuing.';
    }
    for (const [val, label] of [
      [data.personal.linkedin, 'LinkedIn URL'],
      [data.personal.github, 'GitHub URL'],
      [data.personal.portfolio, 'Portfolio URL'],
    ]) {
      if (val.trim() && !isSafeHttpUrl(val)) return `${label} must start with https:// or http://`;
    }
    return null;
  };

  const handleSave = async () => {
    const err = validateForm();
    if (err) {
      setBanner({ text: err, type: 'error' });
      return;
    }
    const title = data.title.trim() || `${data.personal.fullName.trim()} — Resume`;
    setIsBusy(true);
    setBanner(null);
    try {
      const isUpdate = activeId !== null;
      const res = await authFetch(isUpdate ? `/api/resumes/${activeId}` : '/api/resumes', {
        method: isUpdate ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...data, title, generated }),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok || !payload.resume) {
        throw new Error(payload.error || 'Unable to save resume to SQLite.');
      }
      const r = payload.resume as Record<string, unknown>;
      const record: SavedResumeRecord = {
        id: Number(r.id),
        title: String(r.title || title),
        updatedAt: String(r.updated_at || '').replace('T', ' ').slice(0, 16),
        data: (r.data as ResumeData) || data,
        generated: (r.generated as GeneratedResume | null) || generated,
      };
      setSavedResumes((prev) =>
        isUpdate ? prev.map((x) => (x.id === record.id ? record : x)) : [record, ...prev],
      );
      setActiveId(record.id);
      setBanner({ text: `${isUpdate ? 'Updated' : 'Saved'} "${record.title}".`, type: 'success' });
    } catch (e) {
      setBanner({ text: e instanceof Error ? e.message : 'Unable to save resume.', type: 'error' });
    } finally {
      setIsBusy(false);
    }
  };

  const handleGenerateAi = async (section: 'all' | 'objective' | 'projects' | 'experience' | 'skills') => {
    if (isBusy) return;
    const err = validateForm();
    if (err) {
      setBanner({ text: err, type: 'error' });
      return;
    }
    setBanner(null);
    setIsBusy(true);
    try {
      const res = await authFetch('/api/resumes/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...data, section, generated }),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok || !payload.generated) {
        throw new Error(payload.error || 'AI resume generation failed.');
      }
      const nextGen = payload.generated as GeneratedResume;
      setGenerated(nextGen);
      if (nextGen.careerObjective) {
        setData((prev) => ({
          ...prev,
          personal: { ...prev.personal, objective: nextGen.careerObjective || prev.personal.objective },
        }));
      }
      setBanner({
        text: `AI resume generated using ${payload.model}. Switch templates or download PDF anytime.`,
        type: 'success',
      });
    } catch (e) {
      setBanner({
        text: e instanceof Error ? e.message : 'Unable to generate AI resume.',
        type: 'error',
      });
    } finally {
      setIsBusy(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (isBusy) return;
    const err = validateForm();
    if (err) {
      setBanner({ text: err, type: 'error' });
      return;
    }
    setBanner(null);
    setIsBusy(true);
    try {
      const res = await authFetch('/api/resumes/pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...data, generated }),
      });
      if (!res.ok) {
        const errPayload = await res.json().catch(() => ({}));
        throw new Error(errPayload.error || 'PDF generation failed.');
      }
      const blob = await res.blob();
      const safeName = data.personal.fullName.trim().replace(/[^A-Za-z0-9_-]+/g, '_') || 'JobNova_Resume';
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${safeName}_Resume.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setBanner({ text: 'Formatted PDF resume downloaded.', type: 'success' });
    } catch (e) {
      setBanner({ text: e instanceof Error ? e.message : 'PDF export failed.', type: 'error' });
    } finally {
      setIsBusy(false);
    }
  };

  const previewObjective = (generated?.careerObjective || data.personal.objective || '').trim();
  const previewSkills = generated?.skills || data.skills;
  const previewEducation = generated?.education || data.education;
  const previewProjects =
    generated?.projects ||
    data.projects.map((p) => ({
      title: p.title,
      summary: p.description,
      technologies: p.technologies,
      bullets: [
        ...(p.responsibilities ? p.responsibilities.split(/\r?\n/).filter(Boolean) : []),
        ...(p.outcomes ? [`Outcome: ${p.outcomes}`] : []),
      ],
    }));
  const previewExperience =
    generated?.experience ||
    data.experience.map((e) => ({
      entryType: e.entryType,
      organization: e.organization,
      jobTitle: e.jobTitle,
      duration: e.duration,
      bullets: [
        ...(e.responsibilities ? e.responsibilities.split(/\r?\n/).filter(Boolean) : []),
        ...(e.achievements ? e.achievements.split(/\r?\n/).filter(Boolean) : []),
      ],
    }));
  const previewCerts = generated?.certifications || data.certifications;
  const previewAch = generated?.achievements || data.achievements;

  const isMinimal = data.templateId === 'minimal-clean';
  const isTech = data.templateId === 'technical-resume';

  const renderSection = (key: 'objective' | 'skills' | 'projects' | 'experience' | 'education' | 'certs' | 'ach') => {
    const headingClass = isMinimal
      ? 'mb-1.5 border-b border-slate-300 pb-0.5 text-sm font-bold text-slate-900'
      : isTech
        ? 'mb-1.5 border-b border-sky-200 pb-0.5 text-xs font-bold uppercase tracking-wider text-sky-700'
        : 'mb-1.5 border-b border-blue-200 pb-0.5 text-xs font-bold uppercase tracking-wider text-blue-700';

    if (key === 'objective' && previewObjective) {
      return (
        <section key="obj" className="mb-3.5">
          <h3 className={headingClass}>Career Objective</h3>
          <p className="text-[13px] leading-relaxed text-slate-800">{previewObjective}</p>
        </section>
      );
    }
    if (key === 'skills' && SKILL_GROUPS.some((g) => (previewSkills[g.key] || []).length > 0)) {
      return (
        <section key="skills" className="mb-3.5">
          <h3 className={headingClass}>Skills</h3>
          <div className="space-y-1 text-[12.5px] text-slate-800">
            {SKILL_GROUPS.filter((g) => (previewSkills[g.key] || []).length > 0).map((g) => (
              <div key={g.key}>
                <strong className="text-slate-900">{g.label}: </strong>
                <span>{previewSkills[g.key].join(', ')}</span>
              </div>
            ))}
          </div>
        </section>
      );
    }
    if (key === 'projects' && previewProjects.length > 0) {
      return (
        <section key="proj" className="mb-3.5">
          <h3 className={headingClass}>Projects</h3>
          <div className="space-y-2.5">
            {previewProjects.map((p, idx) => (
              <div key={idx}>
                <div className="font-bold text-slate-900">{p.title || 'Project'}</div>
                {p.technologies && (
                  <div className={`text-xs ${isTech ? 'font-mono text-sky-700' : 'text-slate-600'}`}>
                    Technologies: {p.technologies}
                  </div>
                )}
                {p.summary && <div className="text-[12.5px] text-slate-800">{p.summary}</div>}
                {p.bullets && p.bullets.length > 0 && (
                  <ul className="mt-1 list-disc pl-4 text-[12.5px] text-slate-800">
                    {p.bullets.map((b, i) => (
                      <li key={i}>{b}</li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </section>
      );
    }
    if (key === 'experience' && previewExperience.length > 0) {
      return (
        <section key="exp" className="mb-3.5">
          <h3 className={headingClass}>Experience &amp; Internships</h3>
          <div className="space-y-2.5">
            {previewExperience.map((e, idx) => (
              <div key={idx}>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="font-bold text-slate-900">
                    {[e.jobTitle, e.organization].filter(Boolean).join(' — ') || 'Role'}
                    {e.entryType === 'internship' ? ' (Internship)' : ''}
                  </span>
                  <span className="text-xs text-slate-600">{e.duration}</span>
                </div>
                {e.bullets && e.bullets.length > 0 && (
                  <ul className="mt-1 list-disc pl-4 text-[12.5px] text-slate-800">
                    {e.bullets.map((b, i) => (
                      <li key={i}>{b}</li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </section>
      );
    }
    if (key === 'education' && previewEducation.length > 0) {
      return (
        <section key="edu" className="mb-3.5">
          <h3 className={headingClass}>Education</h3>
          <div className="space-y-2">
            {previewEducation.map((e, idx) => (
              <div key={idx}>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="font-bold text-slate-900">
                    {[e.degree, e.institution].filter(Boolean).join(' — ') || 'Education'}
                  </span>
                  <span className="text-xs text-slate-600">
                    {[e.graduationYear, e.score].filter(Boolean).join(' · ')}
                  </span>
                </div>
                {e.university && <div className="text-xs text-slate-600">{e.university}</div>}
              </div>
            ))}
          </div>
        </section>
      );
    }
    if (key === 'certs' && previewCerts.length > 0) {
      return (
        <section key="cert" className="mb-3.5">
          <h3 className={headingClass}>Certifications</h3>
          <ul className="list-disc pl-4 text-[12.5px] text-slate-800">
            {previewCerts.map((c, idx) => (
              <li key={idx}>{[c.name, c.issuer, c.year].filter(Boolean).join(' — ')}</li>
            ))}
          </ul>
        </section>
      );
    }
    if (key === 'ach' && previewAch.length > 0) {
      return (
        <section key="ach" className="mb-2">
          <h3 className={headingClass}>Achievements</h3>
          <ul className="list-disc pl-4 text-[12.5px] text-slate-800">
            {previewAch.map((a, idx) => (
              <li key={idx}>
                {a.title && <strong className="text-slate-900">{a.title}{a.description ? ': ' : ''}</strong>}
                {a.description}
              </li>
            ))}
          </ul>
        </section>
      );
    }
    return null;
  };

  const sectionOrder: Array<'objective' | 'skills' | 'projects' | 'experience' | 'education' | 'certs' | 'ach'> =
    isTech
      ? ['objective', 'skills', 'projects', 'experience', 'education', 'certs', 'ach']
      : isMinimal
        ? ['objective', 'education', 'experience', 'projects', 'skills', 'certs', 'ach']
        : ['objective', 'experience', 'projects', 'education', 'skills', 'certs', 'ach'];

  return (
    <div className="flex-1 overflow-y-auto px-5 py-6 md:px-7">
      <div className="mx-auto max-w-[1280px] space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-50">Resume Builder</h1>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Build an ATS-friendly resume with Gemini AI refinement, live 3-template preview, and multi-page PDF download.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={activeId ?? ''}
              onChange={(e) => {
                const val = e.target.value;
                if (!val) {
                  setActiveId(null);
                  setData(createEmptyResume());
                  setGenerated(null);
                } else {
                  const found = savedResumes.find((r) => r.id === Number(val));
                  if (found) {
                    setActiveId(found.id);
                    setData(found.data);
                    setGenerated(found.generated);
                  }
                }
              }}
              className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              <option value="">Unsaved Draft</option>
              {savedResumes.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.title}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => {
                setActiveId(null);
                setData(createEmptyResume());
                setGenerated(null);
                setBanner(null);
              }}
              className="inline-flex h-9 items-center rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              New
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="inline-flex h-9 items-center rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              {activeId ? 'Update' : 'Save'}
            </button>
            {activeId !== null && (
              <button
                type="button"
                onClick={() =>
                  onRequestConfirm(
                    'Delete Resume',
                    'Delete this saved resume permanently?',
                    'Delete',
                    () => {
                      void (async () => {
                        const r = await authFetch(`/api/resumes/${activeId}`, { method: 'DELETE' });
                        if (r.ok) {
                          setSavedResumes((prev) => prev.filter((item) => item.id !== activeId));
                          setActiveId(null);
                          setData(createEmptyResume());
                          setGenerated(null);
                          setBanner({ text: 'Resume deleted permanently.', type: 'success' });
                        } else {
                          setBanner({ text: 'Unable to delete resume.', type: 'error' });
                        }
                      })();
                    },
                  )
                }
                className="inline-flex h-9 items-center gap-1 rounded-lg border border-red-300 bg-white px-3 text-xs font-semibold text-red-600 hover:bg-red-50 dark:border-red-500/40 dark:bg-slate-800 dark:text-red-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete
              </button>
            )}
            <button
              type="button"
              disabled={isBusy}
              onClick={() => handleGenerateAi('all')}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60 dark:bg-blue-600"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {isBusy ? 'Working...' : 'Generate AI Resume'}
            </button>
            <button
              type="button"
              disabled={isBusy}
              onClick={handleDownloadPdf}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-900 hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <Download className="h-3.5 w-3.5" />
              Download PDF
            </button>
          </div>
        </div>

        {banner && (
          <div
            role="status"
            className={`flex items-center justify-between rounded-lg border px-3.5 py-2 text-xs font-medium ${
              banner.type === 'error'
                ? 'border-red-300 bg-red-50 text-red-700 dark:border-red-500/40 dark:bg-red-500/15 dark:text-red-300'
                : banner.type === 'success'
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300'
                  : 'border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-500/35 dark:bg-blue-500/15 dark:text-blue-200'
            }`}
          >
            <span>{banner.text}</span>
            <button type="button" onClick={() => setBanner(null)} className="underline">
              Dismiss
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Form Editor */}
          <div className="space-y-4 lg:col-span-6">
            <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <h2 className="mb-3 text-sm font-bold text-slate-900 dark:text-slate-50">Resume Setup</h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <input
                  type="text"
                  value={data.title}
                  onChange={(e) => setData({ ...data, title: e.target.value })}
                  placeholder="Resume Title"
                  className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                />
                <select
                  value={data.resumeType}
                  onChange={(e) => setData({ ...data, resumeType: e.target.value as ResumeType })}
                  className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                >
                  <option value="fresher">Fresher Resume</option>
                  <option value="student">Student Resume</option>
                  <option value="experienced">Experienced Professional Resume</option>
                  <option value="internship">Internship Resume</option>
                  <option value="technical">Technical Resume</option>
                </select>
                <select
                  value={data.templateId}
                  onChange={(e) => setData({ ...data, templateId: e.target.value as TemplateId })}
                  className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                >
                  <option value="modern-professional">Modern Professional</option>
                  <option value="minimal-clean">Minimal Clean</option>
                  <option value="technical-resume">Technical Resume</option>
                </select>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <h2 className="mb-3 text-sm font-bold text-slate-900 dark:text-slate-50">Personal Information</h2>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <input
                  type="text"
                  value={data.personal.fullName}
                  onChange={(e) => setData({ ...data, personal: { ...data.personal, fullName: e.target.value } })}
                  placeholder="Full Name *"
                  className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                />
                <input
                  type="email"
                  value={data.personal.email}
                  onChange={(e) => setData({ ...data, personal: { ...data.personal, email: e.target.value } })}
                  placeholder="Email Address *"
                  className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                />
                <input
                  type="tel"
                  value={data.personal.phone}
                  onChange={(e) => setData({ ...data, personal: { ...data.personal, phone: e.target.value } })}
                  placeholder="Phone Number"
                  className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                />
                <input
                  type="text"
                  value={data.personal.location}
                  onChange={(e) => setData({ ...data, personal: { ...data.personal, location: e.target.value } })}
                  placeholder="City & Location"
                  className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                />
                <input
                  type="url"
                  value={data.personal.linkedin}
                  onChange={(e) => setData({ ...data, personal: { ...data.personal, linkedin: e.target.value } })}
                  placeholder="LinkedIn URL"
                  className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                />
                <input
                  type="url"
                  value={data.personal.github}
                  onChange={(e) => setData({ ...data, personal: { ...data.personal, github: e.target.value } })}
                  placeholder="GitHub URL"
                  className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                />
                <input
                  type="url"
                  value={data.personal.portfolio}
                  onChange={(e) => setData({ ...data, personal: { ...data.personal, portfolio: e.target.value } })}
                  placeholder="Portfolio URL"
                  className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs sm:col-span-2 dark:border-slate-700 dark:bg-slate-950"
                />
                <textarea
                  rows={3}
                  value={data.personal.objective}
                  onChange={(e) => setData({ ...data, personal: { ...data.personal, objective: e.target.value } })}
                  placeholder="Career Objective (optional — AI can refine this)"
                  className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs sm:col-span-2 dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
            </div>

            {/* Education */}
            <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900 dark:text-slate-50">Education</h2>
                <button
                  type="button"
                  onClick={() =>
                    setData({
                      ...data,
                      education: [
                        ...data.education,
                        { degree: '', institution: '', university: '', graduationYear: '', score: '' },
                      ],
                    })
                  }
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1 text-xs font-semibold dark:border-slate-700"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Education
                </button>
              </div>
              <div className="space-y-3">
                {data.education.map((edu, idx) => (
                  <div key={idx} className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span>Education #{idx + 1}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setData({ ...data, education: data.education.filter((_, i) => i !== idx) })
                        }
                        className="text-red-600"
                      >
                        Remove
                      </button>
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <input
                        value={edu.degree}
                        onChange={(e) => {
                          const next = [...data.education];
                          next[idx] = { ...edu, degree: e.target.value };
                          setData({ ...data, education: next });
                        }}
                        placeholder="Degree"
                        className="rounded border border-slate-300 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                      />
                      <input
                        value={edu.institution}
                        onChange={(e) => {
                          const next = [...data.education];
                          next[idx] = { ...edu, institution: e.target.value };
                          setData({ ...data, education: next });
                        }}
                        placeholder="Institution Name"
                        className="rounded border border-slate-300 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                      />
                      <input
                        value={edu.university}
                        onChange={(e) => {
                          const next = [...data.education];
                          next[idx] = { ...edu, university: e.target.value };
                          setData({ ...data, education: next });
                        }}
                        placeholder="University"
                        className="rounded border border-slate-300 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                      />
                      <input
                        value={edu.graduationYear}
                        onChange={(e) => {
                          const next = [...data.education];
                          next[idx] = { ...edu, graduationYear: e.target.value };
                          setData({ ...data, education: next });
                        }}
                        placeholder="Graduation Year"
                        className="rounded border border-slate-300 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                      />
                      <input
                        value={edu.score}
                        onChange={(e) => {
                          const next = [...data.education];
                          next[idx] = { ...edu, score: e.target.value };
                          setData({ ...data, education: next });
                        }}
                        placeholder="Percentage / CGPA"
                        className="rounded border border-slate-300 bg-white px-2 py-1.5 text-xs sm:col-span-2 dark:border-slate-700 dark:bg-slate-900"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Skills */}
            <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <h2 className="mb-3 text-sm font-bold text-slate-900 dark:text-slate-50">Skills</h2>
              <div className="space-y-3">
                {SKILL_GROUPS.map((g) => (
                  <div key={g.key}>
                    <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                      {g.label}
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={skillDrafts[g.key] || ''}
                        onChange={(e) => setSkillDrafts({ ...skillDrafts, [g.key]: e.target.value })}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            const raw = (skillDrafts[g.key] || '').trim();
                            if (!raw) return;
                            const tokens = raw.split(',').map((s) => s.trim()).filter(Boolean);
                            setData({
                              ...data,
                              skills: {
                                ...data.skills,
                                [g.key]: Array.from(new Set([...data.skills[g.key], ...tokens])),
                              },
                            });
                            setSkillDrafts({ ...skillDrafts, [g.key]: '' });
                          }
                        }}
                        placeholder={g.placeholder}
                        className="flex-1 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const raw = (skillDrafts[g.key] || '').trim();
                          if (!raw) return;
                          const tokens = raw.split(',').map((s) => s.trim()).filter(Boolean);
                          setData({
                            ...data,
                            skills: {
                              ...data.skills,
                              [g.key]: Array.from(new Set([...data.skills[g.key], ...tokens])),
                            },
                          });
                          setSkillDrafts({ ...skillDrafts, [g.key]: '' });
                        }}
                        className="rounded-lg border border-slate-300 px-3 text-xs font-semibold dark:border-slate-700"
                      >
                        Add
                      </button>
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {data.skills[g.key].map((skill, idx) => (
                        <span
                          key={skill}
                          className="inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-50 px-2 py-0.5 text-xs dark:border-blue-500/35 dark:bg-blue-500/15"
                        >
                          {skill}
                          <button
                            type="button"
                            onClick={() =>
                              setData({
                                ...data,
                                skills: {
                                  ...data.skills,
                                  [g.key]: data.skills[g.key].filter((_, i) => i !== idx),
                                },
                              })
                            }
                            aria-label={`Remove ${skill}`}
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Projects */}
            <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900 dark:text-slate-50">Projects</h2>
                <button
                  type="button"
                  onClick={() =>
                    setData({
                      ...data,
                      projects: [
                        ...data.projects,
                        { title: '', description: '', technologies: '', responsibilities: '', outcomes: '' },
                      ],
                    })
                  }
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1 text-xs font-semibold dark:border-slate-700"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Project
                </button>
              </div>
              <div className="space-y-3">
                {data.projects.map((p, idx) => (
                  <div key={idx} className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span>Project #{idx + 1}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setData({ ...data, projects: data.projects.filter((_, i) => i !== idx) })
                        }
                        className="text-red-600"
                      >
                        Remove
                      </button>
                    </div>
                    <input
                      value={p.title}
                      onChange={(e) => {
                        const next = [...data.projects];
                        next[idx] = { ...p, title: e.target.value };
                        setData({ ...data, projects: next });
                      }}
                      placeholder="Project Title"
                      className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                    />
                    <input
                      value={p.technologies}
                      onChange={(e) => {
                        const next = [...data.projects];
                        next[idx] = { ...p, technologies: e.target.value };
                        setData({ ...data, projects: next });
                      }}
                      placeholder="Technologies Used"
                      className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                    />
                    <textarea
                      rows={2}
                      value={p.description}
                      onChange={(e) => {
                        const next = [...data.projects];
                        next[idx] = { ...p, description: e.target.value };
                        setData({ ...data, projects: next });
                      }}
                      placeholder="Description"
                      className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                    />
                    <textarea
                      rows={2}
                      value={p.responsibilities}
                      onChange={(e) => {
                        const next = [...data.projects];
                        next[idx] = { ...p, responsibilities: e.target.value };
                        setData({ ...data, projects: next });
                      }}
                      placeholder="Responsibilities"
                      className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                    />
                    <input
                      value={p.outcomes}
                      onChange={(e) => {
                        const next = [...data.projects];
                        next[idx] = { ...p, outcomes: e.target.value };
                        setData({ ...data, projects: next });
                      }}
                      placeholder="Project Outcomes"
                      className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Experience & Internships */}
            <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-slate-50">Experience &amp; Internships</h2>
                  <p className="text-[11px] text-slate-500">Optional for freshers and students</p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setData({
                      ...data,
                      experience: [
                        ...data.experience,
                        { entryType: 'internship', organization: '', jobTitle: '', duration: '', responsibilities: '', achievements: '' },
                      ],
                    })
                  }
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1 text-xs font-semibold dark:border-slate-700"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Role
                </button>
              </div>
              <div className="space-y-3">
                {data.experience.map((exp, idx) => (
                  <div key={idx} className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span>Role #{idx + 1}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setData({ ...data, experience: data.experience.filter((_, i) => i !== idx) })
                        }
                        className="text-red-600"
                      >
                        Remove
                      </button>
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <select
                        value={exp.entryType}
                        onChange={(e) => {
                          const next = [...data.experience];
                          next[idx] = { ...exp, entryType: e.target.value as 'internship' | 'experience' };
                          setData({ ...data, experience: next });
                        }}
                        className="rounded border border-slate-300 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                      >
                        <option value="internship">Internship</option>
                        <option value="experience">Work Experience</option>
                      </select>
                      <input
                        value={exp.duration}
                        onChange={(e) => {
                          const next = [...data.experience];
                          next[idx] = { ...exp, duration: e.target.value };
                          setData({ ...data, experience: next });
                        }}
                        placeholder="Duration"
                        className="rounded border border-slate-300 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                      />
                      <input
                        value={exp.organization}
                        onChange={(e) => {
                          const next = [...data.experience];
                          next[idx] = { ...exp, organization: e.target.value };
                          setData({ ...data, experience: next });
                        }}
                        placeholder="Organization Name"
                        className="rounded border border-slate-300 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                      />
                      <input
                        value={exp.jobTitle}
                        onChange={(e) => {
                          const next = [...data.experience];
                          next[idx] = { ...exp, jobTitle: e.target.value };
                          setData({ ...data, experience: next });
                        }}
                        placeholder="Job Title"
                        className="rounded border border-slate-300 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                      />
                    </div>
                    <textarea
                      rows={2}
                      value={exp.responsibilities}
                      onChange={(e) => {
                        const next = [...data.experience];
                        next[idx] = { ...exp, responsibilities: e.target.value };
                        setData({ ...data, experience: next });
                      }}
                      placeholder="Responsibilities"
                      className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                    />
                    <input
                      value={exp.achievements}
                      onChange={(e) => {
                        const next = [...data.experience];
                        next[idx] = { ...exp, achievements: e.target.value };
                        setData({ ...data, experience: next });
                      }}
                      placeholder="Achievements (optional)"
                      className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Certifications & Achievements */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                <div className="mb-2.5 flex items-center justify-between">
                  <h2 className="text-sm font-bold text-slate-900 dark:text-slate-50">Certifications</h2>
                  <button
                    type="button"
                    onClick={() =>
                      setData({
                        ...data,
                        certifications: [...data.certifications, { name: '', issuer: '', year: '' }],
                      })
                    }
                    className="rounded border border-slate-300 px-2 py-1 text-xs font-semibold dark:border-slate-700"
                  >
                    + Add
                  </button>
                </div>
                <div className="space-y-2">
                  {data.certifications.map((c, idx) => (
                    <div key={idx} className="space-y-1.5 rounded border border-slate-200 bg-slate-50 p-2 dark:border-slate-800 dark:bg-slate-950">
                      <input
                        value={c.name}
                        onChange={(e) => {
                          const next = [...data.certifications];
                          next[idx] = { ...c, name: e.target.value };
                          setData({ ...data, certifications: next });
                        }}
                        placeholder="Certificate Name"
                        className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
                      />
                      <div className="flex gap-1.5">
                        <input
                          value={c.issuer}
                          onChange={(e) => {
                            const next = [...data.certifications];
                            next[idx] = { ...c, issuer: e.target.value };
                            setData({ ...data, certifications: next });
                          }}
                          placeholder="Issuer"
                          className="flex-1 rounded border border-slate-300 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
                        />
                        <input
                          value={c.year}
                          onChange={(e) => {
                            const next = [...data.certifications];
                            next[idx] = { ...c, year: e.target.value };
                            setData({ ...data, certifications: next });
                          }}
                          placeholder="Year"
                          className="w-16 rounded border border-slate-300 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setData({ ...data, certifications: data.certifications.filter((_, i) => i !== idx) })
                          }
                          className="text-xs text-red-600"
                        >
                          ×
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                <div className="mb-2.5 flex items-center justify-between">
                  <h2 className="text-sm font-bold text-slate-900 dark:text-slate-50">Achievements</h2>
                  <button
                    type="button"
                    onClick={() =>
                      setData({
                        ...data,
                        achievements: [...data.achievements, { title: '', description: '' }],
                      })
                    }
                    className="rounded border border-slate-300 px-2 py-1 text-xs font-semibold dark:border-slate-700"
                  >
                    + Add
                  </button>
                </div>
                <div className="space-y-2">
                  {data.achievements.map((a, idx) => (
                    <div key={idx} className="space-y-1.5 rounded border border-slate-200 bg-slate-50 p-2 dark:border-slate-800 dark:bg-slate-950">
                      <div className="flex gap-1.5">
                        <input
                          value={a.title}
                          onChange={(e) => {
                            const next = [...data.achievements];
                            next[idx] = { ...a, title: e.target.value };
                            setData({ ...data, achievements: next });
                          }}
                          placeholder="Title / Award"
                          className="flex-1 rounded border border-slate-300 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setData({ ...data, achievements: data.achievements.filter((_, i) => i !== idx) })
                          }
                          className="text-xs text-red-600"
                        >
                          ×
                        </button>
                      </div>
                      <input
                        value={a.description}
                        onChange={(e) => {
                          const next = [...data.achievements];
                          next[idx] = { ...a, description: e.target.value };
                          setData({ ...data, achievements: next });
                        }}
                        placeholder="Details"
                        className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Live Resume Preview */}
          <div className="lg:col-span-6">
            <div className="sticky top-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-900">
                <span className="text-xs font-semibold text-blue-700 dark:text-blue-400">
                  {generated ? 'AI-Enhanced Preview' : 'Live Draft Preview'}
                </span>
                <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-800">
                  {(
                    [
                      ['modern-professional', 'Modern'],
                      ['minimal-clean', 'Minimal'],
                      ['technical-resume', 'Technical'],
                    ] as Array<[TemplateId, string]>
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setData({ ...data, templateId: id })}
                      className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                        data.templateId === id
                          ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-50'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-100 p-4 dark:border-slate-800 dark:bg-slate-950">
                <article
                  className={`min-h-[720px] rounded bg-white p-8 text-slate-900 shadow-md ${
                    isMinimal ? 'font-serif' : 'font-sans'
                  }`}
                >
                  <header
                    className={`mb-4 pb-3 ${
                      isMinimal
                        ? 'border-b border-slate-400 text-center'
                        : isTech
                          ? 'border-b-2 border-sky-700'
                          : 'border-b-2 border-blue-700'
                    }`}
                  >
                    <h2 className="text-2xl font-extrabold text-slate-900">
                      {data.personal.fullName.trim() || 'Your Full Name'}
                    </h2>
                    <div
                      className={`mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-600 ${
                        isMinimal ? 'justify-center' : ''
                      }`}
                    >
                      {[data.personal.email, data.personal.phone, data.personal.location]
                        .filter((v) => v.trim())
                        .map((v, i) => (
                          <span key={i}>{v}</span>
                        ))}
                    </div>
                    <div
                      className={`mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-blue-700 ${
                        isMinimal ? 'justify-center' : ''
                      }`}
                    >
                      {[data.personal.linkedin, data.personal.github, data.personal.portfolio]
                        .filter((v) => isSafeHttpUrl(v))
                        .map((u, i) => (
                          <a key={i} href={u} target="_blank" rel="noopener noreferrer" className="hover:underline">
                            {u}
                          </a>
                        ))}
                    </div>
                  </header>

                  {sectionOrder.map((secKey) => renderSection(secKey))}
                </article>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
