/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  File,
  FileText,
  Loader2,
  MessageSquare,
  Paperclip,
  Plus,
  Send,
  X,
} from 'lucide-react';
import { authFetch } from '../lib/authClient';

interface AttachmentMeta {
  name: string;
  type: 'image' | 'pdf' | 'document' | string;
  size: number;
  mime?: string;
  thumbnail?: string;
}

interface SelectedAttachment {
  id: string;
  file: File;
  name: string;
  size: number;
  type: 'image' | 'pdf' | 'document';
  previewUrl?: string;
}

interface ChatMessage {
  id: number;
  role: 'user' | 'assistant';
  content: string;
  attachments?: AttachmentMeta[];
  attachment?: AttachmentMeta | null;
  createdAt: string;
}

interface ChatSession {
  id: number;
  title: string;
  updatedAt: string;
  messages: ChatMessage[];
}

interface ChatWorkspaceProps {
  onRequestConfirm: (
    title: string,
    message: string,
    proceedLabel: string,
    onConfirm: () => void,
  ) => void;
}

function formatFileSize(bytes: number): string {
  if (bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const INLINE_MARKDOWN_RE =
  /(`[^`]+`|\*\*\*(?=\S)(?:(?!\*\*\*).)*?\S\*\*\*|\*\*(?=\S)(?:(?!\*\*).)*?\S\*\*|\*(?=\S)[^*]*?\S\*)/g;

function renderInlineTokens(text: string, depth = 0): React.ReactNode[] {
  if (depth > 4) return [<React.Fragment key="t">{text}</React.Fragment>];
  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  const regex = new RegExp(INLINE_MARKDOWN_RE.source, 'g');
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(<React.Fragment key={`txt-${idx++}`}>{text.slice(lastIndex, match.index)}</React.Fragment>);
    }
    const token = match[0];
    if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={`code-${idx++}`}
          className="rounded border border-slate-200 bg-slate-100 px-1 py-0.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith('***') && token.endsWith('***') && token.length > 6) {
      nodes.push(
        <em key={`bi-${idx++}`} className="italic">
          <strong className="font-semibold text-slate-900 dark:text-slate-50">
            {renderInlineTokens(token.slice(3, -3), depth + 1)}
          </strong>
        </em>,
      );
    } else if (token.startsWith('**') && token.endsWith('**') && token.length > 4) {
      nodes.push(
        <strong key={`b-${idx++}`} className="font-semibold text-slate-900 dark:text-slate-50">
          {renderInlineTokens(token.slice(2, -2), depth + 1)}
        </strong>,
      );
    } else if (token.startsWith('*') && token.endsWith('*') && token.length > 2) {
      nodes.push(
        <em key={`i-${idx++}`} className="italic">
          {renderInlineTokens(token.slice(1, -1), depth + 1)}
        </em>,
      );
    } else {
      nodes.push(<React.Fragment key={`raw-${idx++}`}>{token}</React.Fragment>);
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(<React.Fragment key={`end-${idx}`}>{text.slice(lastIndex)}</React.Fragment>);
  }
  return nodes;
}

function FormattedMessage({ content }: { content: string }) {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const blocks: React.ReactNode[] = [];
  let listItems: string[] = [];
  let listType: 'ul' | 'ol' | null = null;

  const flushList = (keyBase: number) => {
    if (!listType || listItems.length === 0) return;
    const Tag = listType;
    blocks.push(
      <Tag
        key={`list-${keyBase}`}
        className={`flex flex-col gap-1 pl-5 ${listType === 'ul' ? 'list-disc' : 'list-decimal'}`}
      >
        {listItems.map((item, idx) => (
          <li key={idx}>{renderInlineTokens(item)}</li>
        ))}
      </Tag>,
    );
    listItems = [];
    listType = null;
  };

  lines.forEach((line, idx) => {
    const trimmed = line.trim();
    if (!trimmed) {
      flushList(idx);
      return;
    }

    const quoteMatch = trimmed.match(/^>\s?(.*)$/);
    if (quoteMatch) {
      flushList(idx);
      blocks.push(
        <blockquote
          key={`q-${idx}`}
          className="border-l-2 border-slate-300 pl-3 italic leading-relaxed text-slate-700 dark:border-slate-600 dark:text-slate-300"
        >
          {renderInlineTokens(quoteMatch[1])}
        </blockquote>,
      );
      return;
    }

    const headingMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      flushList(idx);
      const level = headingMatch[1].length;
      const cls =
        level === 1
          ? 'mt-1.5 text-base font-bold text-slate-900 dark:text-slate-50'
          : 'mt-1 text-[14.5px] font-bold text-slate-900 dark:text-slate-50';
      blocks.push(
        <div key={`h-${idx}`} className={cls}>
          {renderInlineTokens(headingMatch[2])}
        </div>,
      );
      return;
    }

    const ulMatch = trimmed.match(/^[-*]\s+(.+)$/);
    if (ulMatch) {
      if (listType !== 'ul') {
        flushList(idx);
        listType = 'ul';
      }
      listItems.push(ulMatch[1]);
      return;
    }

    const olMatch = trimmed.match(/^\d+\.\s+(.+)$/);
    if (olMatch) {
      if (listType !== 'ol') {
        flushList(idx);
        listType = 'ol';
      }
      listItems.push(olMatch[1]);
      return;
    }

    flushList(idx);
    blocks.push(
      <p key={`p-${idx}`} className="leading-relaxed">
        {renderInlineTokens(line)}
      </p>,
    );
  });

  flushList(lines.length);
  return <div className="flex flex-col gap-2 text-sm text-slate-900 dark:text-slate-100">{blocks}</div>;
}

export default function ChatWorkspace(_props: ChatWorkspaceProps) {
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<number | null>(null);
  const [draft, setDraft] = useState('');
  const [selectedAttachments, setSelectedAttachments] = useState<SelectedAttachment[]>([]);
  const [isSending, setIsSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [previewModalImage, setPreviewModalImage] = useState<string | null>(null);

  const chatInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const scrollAreaRef = useRef<HTMLDivElement | null>(null);

  // Clean up object URLs on unmount
  useEffect(() => {
    return () => {
      selectedAttachments.forEach((a) => {
        if (a.previewUrl) URL.revokeObjectURL(a.previewUrl);
      });
    };
  }, [selectedAttachments]);

  const mapServerMessage = (raw: Record<string, unknown>): ChatMessage => {
    let attachments: AttachmentMeta[] = [];
    if (Array.isArray(raw.attachments)) {
      attachments = (raw.attachments as Array<Record<string, unknown>>).map((a) => ({
        name: String(a.name || 'Attachment'),
        type: String(a.type || 'document'),
        size: Number(a.size || 0),
        mime: a.mime ? String(a.mime) : undefined,
        thumbnail: a.thumbnail ? String(a.thumbnail) : undefined,
      }));
    } else if (raw.attachment_name) {
      const name = String(raw.attachment_name);
      attachments = [
        {
          name,
          type: name.endsWith('.pdf') ? 'pdf' : 'document',
          size: Number(raw.attachment_size || 0),
        },
      ];
    }
    return {
      id: Number(raw.id),
      role: raw.role === 'user' ? 'user' : 'assistant',
      content: String(raw.content || ''),
      attachments,
      createdAt: String(raw.created_at || '').replace('T', ' ').slice(0, 16),
    };
  };

  const loadSessions = async () => {
    try {
      const res = await authFetch('/api/sessions');
      if (!res.ok) return;
      const data = await res.json().catch(() => ({}));
      const rows = Array.isArray(data.sessions) ? (data.sessions as Array<Record<string, unknown>>) : [];
      setSessions(
        rows.map((r) => ({
          id: Number(r.id),
          title: String(r.title || 'Career Chat'),
          updatedAt: String(r.updated_at || '').replace('T', ' ').slice(0, 16),
          messages: [],
        })),
      );
      if (rows.length > 0 && activeSessionId === null) {
        const firstId = Number(rows[0].id);
        setActiveSessionId(firstId);
        void loadMessages(firstId);
      }
    } catch {
      // Ignore transient load error
    }
  };

  const loadMessages = async (sessionId: number) => {
    try {
      const res = await authFetch(`/api/sessions/${sessionId}/messages`);
      if (!res.ok) return;
      const data = await res.json().catch(() => ({}));
      const msgs = Array.isArray(data.messages)
        ? (data.messages as Array<Record<string, unknown>>).map(mapServerMessage)
        : [];
      const sess = (data.session && typeof data.session === 'object' ? data.session : {}) as Record<string, unknown>;
      setSessions((prev) =>
        prev.map((s) =>
          s.id === sessionId
            ? {
                ...s,
                title: String(sess.title || s.title),
                messages: msgs,
              }
            : s,
        ),
      );
    } catch {
      // Keep state
    }
  };

  useEffect(() => {
    void loadSessions();
  }, []);

  const activeSession = sessions.find((s) => s.id === activeSessionId) ?? null;

  useEffect(() => {
    if (scrollAreaRef.current) {
      scrollAreaRef.current.scrollTop = scrollAreaRef.current.scrollHeight;
    }
  }, [activeSession?.messages.length, isSending]);

  const handleCreateSession = async (title = 'New Career Chat') => {
    setErrorMsg(null);
    try {
      const res = await authFetch('/api/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, category: 'career' }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.session) {
        throw new Error(data.error || 'Unable to create conversation.');
      }
      const s = data.session as Record<string, unknown>;
      const created: ChatSession = {
        id: Number(s.id),
        title: String(s.title || title),
        updatedAt: String(s.updated_at || '').replace('T', ' ').slice(0, 16),
        messages: [],
      };
      setSessions((prev) => [created, ...prev]);
      setActiveSessionId(created.id);
      setTimeout(() => chatInputRef.current?.focus(), 0);
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'Unable to create new conversation.');
    }
  };

  const handleFilesSelected = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setErrorMsg(null);

    const ALLOWED_EXTS = ['.pdf', '.docx', '.doc', '.txt', '.jpg', '.jpeg', '.png', '.webp'];
    const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB
    const MAX_ATTACHMENTS = 5;

    const newItems: SelectedAttachment[] = [];
    const currentCount = selectedAttachments.length;

    for (let i = 0; i < files.length; i++) {
      if (currentCount + newItems.length >= MAX_ATTACHMENTS) {
        setErrorMsg(`You can attach up to ${MAX_ATTACHMENTS} files per message.`);
        break;
      }
      const f = files[i];
      const ext = '.' + (f.name.split('.').pop() || '').toLowerCase();
      if (!ALLOWED_EXTS.includes(ext)) {
        setErrorMsg(`Unsupported file: "${f.name}". Supported: PDF, DOCX, TXT, DOC, JPG, JPEG, PNG, WEBP.`);
        continue;
      }
      if (f.size > MAX_FILE_SIZE) {
        setErrorMsg(`"${f.name}" exceeds the 5 MB file size limit.`);
        continue;
      }

      let fileType: 'image' | 'pdf' | 'document' = 'document';
      let previewUrl: string | undefined;

      if (['.jpg', '.jpeg', '.png', '.webp'].includes(ext) || f.type.startsWith('image/')) {
        fileType = 'image';
        previewUrl = URL.createObjectURL(f);
      } else if (ext === '.pdf' || f.type === 'application/pdf') {
        fileType = 'pdf';
      } else {
        fileType = 'document';
      }

      newItems.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        file: f,
        name: f.name,
        size: f.size,
        type: fileType,
        previewUrl,
      });
    }

    if (newItems.length > 0) {
      setSelectedAttachments((prev) => [...prev, ...newItems]);
    }
  };

  const handleRemoveAttachment = (id: string) => {
    setSelectedAttachments((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target?.previewUrl) {
        URL.revokeObjectURL(target.previewUrl);
      }
      return prev.filter((item) => item.id !== id);
    });
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if ((!text && selectedAttachments.length === 0) || isSending) return;

    setErrorMsg(null);
    setIsSending(true);

    let sid = activeSessionId;
    try {
      if (sid === null) {
        const titleText =
          text.slice(0, 48) ||
          (selectedAttachments[0]?.name ? `Files: ${selectedAttachments[0].name}` : 'New Career Chat');
        const sRes = await authFetch('/api/sessions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ title: titleText, category: 'career' }),
        });
        const sData = await sRes.json().catch(() => ({}));
        if (!sRes.ok || !sData.session?.id) {
          throw new Error(sData.error || 'Unable to start conversation.');
        }
        sid = Number(sData.session.id);
        const created: ChatSession = {
          id: sid,
          title: String(sData.session.title || titleText),
          updatedAt: String(sData.session.updated_at || '').replace('T', ' ').slice(0, 16),
          messages: [],
        };
        setSessions((prev) => [created, ...prev]);
        setActiveSessionId(sid);
      }

      const fd = new FormData();
      if (text) {
        fd.append('content', text);
      }
      for (const item of selectedAttachments) {
        fd.append('attachments', item.file);
      }

      const res = await authFetch(`/api/sessions/${sid}/messages`, {
        method: 'POST',
        body: fd,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !Array.isArray(data.messages)) {
        throw new Error(data.error || `AI request failed (HTTP ${res.status}).`);
      }

      const newMsgs = (data.messages as Array<Record<string, unknown>>).map(mapServerMessage);
      const updatedTitle = String(data.session?.title || text.slice(0, 48));
      const updatedAt = String(data.session?.updated_at || '').replace('T', ' ').slice(0, 16);

      setSessions((prev) =>
        prev.map((item) =>
          item.id === sid
            ? {
                ...item,
                title: updatedTitle,
                updatedAt,
                messages: [...item.messages, ...newMsgs],
              }
            : item,
        ),
      );

      // Clean up object URLs
      selectedAttachments.forEach((a) => {
        if (a.previewUrl) URL.revokeObjectURL(a.previewUrl);
      });
      setSelectedAttachments([]);
      setDraft('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to send message.');
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="flex flex-1 overflow-hidden">
      {/* Main Chat Area */}
      <div className="flex flex-1 flex-col bg-slate-50 dark:bg-[#0b1120]">
        {/* Clean, Simple Top Header with NO top upload section */}
        <header className="flex h-14 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4 dark:border-slate-800 dark:bg-slate-900 md:px-6">
          <div className="flex items-center gap-2.5">
            <MessageSquare className="h-5 w-5 text-blue-700 dark:text-blue-400" />
            <div>
              <h1 className="text-sm font-bold text-slate-900 dark:text-slate-50">
                {activeSession ? activeSession.title : 'AI Career & Resume Assistant'}
              </h1>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Specialized in careers, jobs, resumes, and interview prep
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleCreateSession('New Career Chat')}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-blue-700 px-3 text-xs font-semibold text-white transition-colors hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>New Conversation</span>
            </button>
          </div>
        </header>

        {errorMsg && (
          <div role="status" className="border-b border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700 dark:border-red-500/40 dark:bg-red-500/15 dark:text-red-300">
            <span>{errorMsg}</span>
            <button type="button" onClick={() => setErrorMsg(null)} className="ml-3 underline font-semibold">
              Dismiss
            </button>
          </div>
        )}

        {/* Message Area */}
        <div ref={scrollAreaRef} className="flex-1 overflow-y-auto p-4 md:p-6">
          <div className="mx-auto flex w-full max-w-[1040px] flex-col gap-4">
            {(!activeSession || activeSession.messages.length === 0) ? (
              <div className="my-8 rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-xs dark:border-slate-800 dark:bg-slate-900 md:p-8">
                <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-400">
                  <MessageSquare className="h-6 w-6" />
                </div>
                <h2 className="mb-1 text-base font-bold text-slate-900 dark:text-slate-50">
                  JobNova Career &amp; Resume Assistant
                </h2>
                <p className="mx-auto mb-6 max-w-[560px] text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  Get personalized career advice, resume analysis, job description breakdowns, certificate reviews, and technical interview preparation.
                </p>

                <div className="flex flex-wrap justify-center gap-2">
                  {[
                    'How do I become a software developer?',
                    'Which jobs are suitable for BCA freshers?',
                    'What skills are required for a Data Analyst?',
                    'How do I prepare for a technical interview?',
                    'How do I write a professional cover letter?',
                  ].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        setDraft(preset);
                        setTimeout(() => chatInputRef.current?.focus(), 0);
                      }}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              activeSession.messages.map((m) => {
                const isUser = m.role === 'user';
                const hasAttachments = m.attachments && m.attachments.length > 0;
                const isAutoGeneratedText = m.content.startsWith('[Attached: ') && hasAttachments;

                return (
                  <div
                    key={m.id}
                    className={`flex gap-3 ${isUser ? 'justify-end' : 'justify-start'}`}
                  >
                    {!isUser && (
                      <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-700 text-xs font-bold text-white shadow-xs">
                        JN
                      </span>
                    )}
                    <div
                      className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm shadow-xs sm:max-w-[75%] ${
                        isUser
                          ? 'bg-blue-700 text-white dark:bg-blue-600'
                          : 'border border-slate-200 bg-white text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-50'
                      }`}
                    >
                      {/* Attached items inside bubble */}
                      {hasAttachments && (
                        <div className="mb-2.5 flex flex-wrap gap-2">
                          {m.attachments!.map((att, idx) => (
                            <div
                              key={idx}
                              className={`overflow-hidden rounded-xl border ${
                                isUser
                                  ? 'border-blue-400/40 bg-blue-800/40 text-white'
                                  : 'border-slate-200 bg-slate-50 text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                              }`}
                            >
                              {att.type === 'image' && att.thumbnail ? (
                                <div className="group relative">
                                  <img
                                    src={att.thumbnail}
                                    alt={att.name}
                                    onClick={() => setPreviewModalImage(att.thumbnail || null)}
                                    className="max-h-52 max-w-full cursor-zoom-in rounded-lg object-contain transition-transform group-hover:scale-[1.01]"
                                  />
                                  <div className="px-2.5 py-1 text-[11px] font-medium truncate max-w-[220px] opacity-90">
                                    {att.name}
                                  </div>
                                </div>
                              ) : (
                                <div className="flex items-center gap-2.5 px-3 py-2 text-xs">
                                  {att.type === 'pdf' ? (
                                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-red-500/20 text-red-300 dark:text-red-400 font-bold text-[10px]">
                                      PDF
                                    </span>
                                  ) : att.type === 'image' ? (
                                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-500/20 text-amber-300 dark:text-amber-400 font-bold text-[10px]">
                                      IMG
                                    </span>
                                  ) : (
                                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-500/20 text-blue-200 dark:text-blue-300 font-bold text-[10px]">
                                      DOC
                                    </span>
                                  )}
                                  <div className="min-w-0 max-w-[190px]">
                                    <p className="truncate font-semibold">{att.name}</p>
                                    <p className="text-[10px] opacity-75">
                                      {formatFileSize(att.size)} &bull; {att.type.toUpperCase()}
                                    </p>
                                  </div>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Text content */}
                      {(!isAutoGeneratedText && m.content) ? (
                        isUser ? (
                          <p className="whitespace-pre-wrap leading-relaxed">{m.content}</p>
                        ) : (
                          <FormattedMessage content={m.content} />
                        )
                      ) : null}

                      <span
                        className={`mt-1.5 block text-[10px] tabular-nums ${
                          isUser ? 'text-blue-100' : 'text-slate-400'
                        }`}
                      >
                        {m.createdAt}
                      </span>
                    </div>
                  </div>
                );
              })
            )}

            {isSending && (
              <div className="flex gap-3 justify-start">
                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-700 text-xs font-bold text-white shadow-xs">
                  JN
                </span>
                <div className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-slate-500 shadow-xs dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
                  <Loader2 className="h-4 w-4 animate-spin text-blue-700 dark:text-blue-400" />
                  <span className="text-xs font-medium">JobNova AI is analyzing and preparing response...</span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Message Input Form: Keeps uploading strictly inside the chat input */}
        <div className="border-t border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900 md:p-4">
          <form onSubmit={handleSendMessage} className="mx-auto w-full max-w-[1040px]">
            {/* Hidden multi-file input */}
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".pdf,.docx,.doc,.txt,.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/msword,text/plain"
              className="sr-only"
              onChange={(e) => {
                handleFilesSelected(e.target.files);
                e.target.value = '';
              }}
            />

            {/* Selected Attachments Preview Shelf Inside Message Composer */}
            {selectedAttachments.length > 0 && (
              <div className="mb-2.5 rounded-xl border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-950/70">
                <div className="mb-2 flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
                  <div className="flex items-center gap-1.5">
                    <Paperclip className="h-3.5 w-3.5 text-blue-700 dark:text-blue-400" />
                    <span>Attachments ({selectedAttachments.length}/5)</span>
                  </div>
                  <span className="text-[11px] font-normal text-slate-400">
                    PDF, DOCX, TXT, DOC, JPG, PNG, WEBP
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {selectedAttachments.map((att) => (
                    <div
                      key={att.id}
                      className="group relative flex items-center gap-2 rounded-lg border border-slate-200 bg-white p-1.5 shadow-2xs dark:border-slate-700 dark:bg-slate-800"
                    >
                      {att.type === 'image' && att.previewUrl ? (
                        <img
                          src={att.previewUrl}
                          alt={att.name}
                          className="h-9 w-9 shrink-0 rounded object-cover"
                        />
                      ) : att.type === 'pdf' ? (
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded bg-red-100 text-red-700 dark:bg-red-500/20 dark:text-red-400">
                          <FileText className="h-4 w-4" />
                        </div>
                      ) : (
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-400">
                          <File className="h-4 w-4" />
                        </div>
                      )}
                      <div className="min-w-0 max-w-[150px] pr-1">
                        <p className="truncate text-xs font-medium text-slate-800 dark:text-slate-200" title={att.name}>
                          {att.name}
                        </p>
                        <p className="text-[10px] text-slate-400">
                          {formatFileSize(att.size)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveAttachment(att.id)}
                        disabled={isSending}
                        aria-label={`Remove ${att.name}`}
                        className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-red-600 dark:hover:bg-slate-700 dark:hover:text-red-400"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Input Bar with Attachment (+) Button */}
            <div className="flex items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-2 py-1.5 shadow-xs focus-within:border-blue-600 focus-within:bg-white dark:border-slate-700 dark:bg-slate-950 dark:focus-within:bg-slate-900">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isSending || selectedAttachments.length >= 5}
                title="Attach pictures (JPG, PNG, WEBP), documents (DOC, DOCX, TXT), or PDFs"
                aria-label="Attach files"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/70 hover:text-blue-700 disabled:opacity-40 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-blue-400 transition-colors"
              >
                <Plus className="h-4 w-4" />
              </button>

              <input
                ref={chatInputRef}
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={
                  selectedAttachments.length > 0
                    ? `Ask about ${selectedAttachments.map((a) => a.name).join(', ')}...`
                    : 'Ask about careers, jobs, resume improvement, or interview prep...'
                }
                className="flex-1 bg-transparent px-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-hidden dark:text-slate-100"
              />

              <button
                type="submit"
                disabled={isSending || (!draft.trim() && selectedAttachments.length === 0)}
                aria-label="Send message"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-700 text-white transition-colors hover:bg-blue-800 disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500"
              >
                {isSending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Lightbox / Full-size image modal */}
      {previewModalImage && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setPreviewModalImage(null)}
        >
          <div className="relative max-h-[90vh] max-w-[90vw]" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setPreviewModalImage(null)}
              className="absolute -top-10 right-0 rounded-full bg-white/20 p-1.5 text-white hover:bg-white/40 focus:outline-hidden"
              aria-label="Close image preview"
            >
              <X className="h-5 w-5" />
            </button>
            <img
              src={previewModalImage}
              alt="Attachment full view"
              className="max-h-[85vh] max-w-full rounded-xl object-contain shadow-2xl"
            />
          </div>
        </div>
      )}
    </div>
  );
}
