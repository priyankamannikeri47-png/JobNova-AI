(() => {
  "use strict";

  const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024; // 5 MB
  const ALLOWED_EXTENSIONS = [".pdf", ".docx", ".txt"];
  const ALLOWED_MIME_TYPES = [
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "text/plain",
  ];

  const MODULES = {
    "resume-builder": {
      title: "Resume Builder",
      subtitle: "Create a professional resume with AI assistance.",
      stageNote: "AI Career Module · Active via Chat",
      prompt:
        "Help me structure an ATS-friendly resume for an entry-level role based on my projects and coursework.",
      capabilities: [
        "Guided section-by-section resume authoring for students and graduates",
        "Impact-oriented bullet point refinement and clean formatting presets",
        "Direct export preparation for job applications",
      ],
      icon: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M16 13H8M16 17H8M10 9H8" stroke-linecap="round"/></svg>',
    },
    "resume-analyzer": {
      title: "Resume Analyzer",
      subtitle: "Review your resume and discover improvement opportunities.",
      stageNote: "AI Career Module · Active via Chat",
      prompt:
        "What key sections and measurable details should I verify when reviewing my graduate resume?",
      capabilities: [
        "Structured resume upload review against industry hiring standards",
        "Missing keyword detection and clarity improvements",
        "Actionable suggestions for stronger phrasing and measurable outcomes",
      ],
      icon: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><circle cx="11.5" cy="14.5" r="2.5"/><path d="M13.5 16.5L16 19" stroke-linecap="round"/></svg>',
    },
    "cover-letter": {
      title: "Cover Letter Generator",
      subtitle: "Generate professional job-specific cover letters.",
      stageNote: "AI Career Module · Active via Chat",
      prompt:
        "Outline a concise three-paragraph cover letter template for a recent graduate applying to a junior role.",
      capabilities: [
        "Role-tailored opening, value proposition, and closing call to action",
        "Tone adjustment for internships, graduate schemes, and full-time applications",
        "Consistent alignment with your resume achievements",
      ],
      icon: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6" stroke-linecap="round"/></svg>',
    },
    "jd-analyzer": {
      title: "Job Description Analyzer",
      subtitle: "Understand job requirements and identify important skills.",
      stageNote: "AI Career Module · Active via Chat",
      prompt:
        "How can I extract priority technical skills and qualifications from a software engineering job description?",
      capabilities: [
        "Breakdown of required vs. preferred technical and soft skills",
        "Checklist of domain terms to highlight in your application",
        "Role readiness gap identification before you apply",
      ],
      icon: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2M12 12v4M10 14h4" stroke-linecap="round"/></svg>',
    },
    "interview-prep": {
      title: "Interview Preparation",
      subtitle: "Practice interview questions and improve your answers.",
      stageNote: "AI Career Module · Active via Chat",
      prompt:
        "Give me a structured STAR framework example for answering a behavioral teamwork interview question.",
      capabilities: [
        "Role-specific technical and behavioral question sets",
        "STAR (Situation, Task, Action, Result) answer coaching",
        "Follow-up refinement for clarity and confidence",
      ],
      icon: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2M12 19v3M8 22h8" stroke-linecap="round"/></svg>',
    },
    "career-guidance": {
      title: "Career Guidance",
      subtitle: "Explore career paths and professional development opportunities.",
      stageNote: "AI Career Module · Active via Chat",
      prompt:
        "What career pathways and portfolio projects should a final-year student prioritize for technical roles?",
      capabilities: [
        "Entry-level career roadmaps across engineering, product, and analytics",
        "Skill-building milestones for internships and first full-time roles",
        "Networking and application strategy guidance",
      ],
      icon: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76" stroke-linejoin="round"/></svg>',
    },
  };

  const state = {
    activeView: "chat",
    activeModuleKey: null,
    activeSessionId: null,
    sessions: [],
    isSending: false,
    isLoadingSession: false,
    pendingAttachment: null,
    retryAction: null,
    confirmAction: null,
    theme: localStorage.getItem("jobnova_theme") || "light",
    compactChat: localStorage.getItem("jobnova_compact") === "true",
  };

  const els = {
    sidebar: document.getElementById("sidebar"),
    sidebarBackdrop: document.getElementById("sidebarBackdrop"),
    mobileMenuBtn: document.getElementById("mobileMenuBtn"),
    mobileCloseBtn: document.getElementById("mobileCloseBtn"),
    brandHomeLink: document.getElementById("brandHomeLink"),
    newChatBtn: document.getElementById("newChatBtn"),
    dashboardHomeBtn: document.getElementById("dashboardHomeBtn"),
    backToDashboardBtn: document.getElementById("backToDashboardBtn"),
    clearChatBtn: document.getElementById("clearChatBtn"),
    deleteChatBtn: document.getElementById("deleteChatBtn"),
    navItems: document.querySelectorAll(".nav-item"),
    activeViewLabel: document.getElementById("activeViewLabel"),
    sidebarSearchInput: document.getElementById("sidebarSearchInput"),
    sessionsList: document.getElementById("sessionsList"),
    sessionCount: document.getElementById("sessionCount"),
    healthBackend: document.getElementById("healthBackend"),
    healthDb: document.getElementById("healthDb"),
    chatView: document.getElementById("chatView"),
    resumeBuilderView: document.getElementById("resumeBuilderView"),
    resumeAnalyzerView: document.getElementById("resumeAnalyzerView"),
    coverLetterView: document.getElementById("coverLetterView"),
    jdAnalyzerView: document.getElementById("jdAnalyzerView"),
    interviewPrepView: document.getElementById("interviewPrepView"),
    moduleView: document.getElementById("moduleView"),
    historyView: document.getElementById("historyView"),
    profileView: document.getElementById("profileView"),
    settingsView: document.getElementById("settingsView"),
    chatScrollArea: document.getElementById("chatScrollArea"),
    welcomeDashboard: document.getElementById("welcomeDashboard"),
    threadPanel: document.getElementById("threadPanel"),
    threadTitle: document.getElementById("threadTitle"),
    threadMeta: document.getElementById("threadMeta"),
    threadLoadingIndicator: document.getElementById("threadLoadingIndicator"),
    messagesList: document.getElementById("messagesList"),
    typingIndicator: document.getElementById("typingIndicator"),
    quickCards: document.querySelectorAll(".quick-card"),
    chatForm: document.getElementById("chatForm"),
    chatErrorBanner: document.getElementById("chatErrorBanner"),
    chatErrorText: document.getElementById("chatErrorText"),
    chatRetryBtn: document.getElementById("chatRetryBtn"),
    chatErrorDismissBtn: document.getElementById("chatErrorDismissBtn"),
    messageInput: document.getElementById("messageInput"),
    sendBtn: document.getElementById("sendBtn"),
    attachBtn: document.getElementById("attachBtn"),
    fileAttachmentInput: document.getElementById("fileAttachmentInput"),
    attachmentPreview: document.getElementById("attachmentPreview"),
    attachmentName: document.getElementById("attachmentName"),
    removeAttachmentBtn: document.getElementById("removeAttachmentBtn"),
    moduleIconBox: document.getElementById("moduleIconBox"),
    moduleStageNote: document.getElementById("moduleStageNote"),
    moduleTitle: document.getElementById("moduleTitle"),
    moduleSubtitle: document.getElementById("moduleSubtitle"),
    moduleCapabilities: document.getElementById("moduleCapabilities"),
    moduleToChatBtn: document.getElementById("moduleToChatBtn"),
    moduleBackBtn: document.getElementById("moduleBackBtn"),
    historySearchInput: document.getElementById("historySearchInput"),
    historyTableBody: document.getElementById("historyTableBody"),
    historyNewChatBtn: document.getElementById("historyNewChatBtn"),
    themeButtons: document.querySelectorAll("[data-theme-choice]"),
    compactToggleBtn: document.getElementById("compactToggleBtn"),
    settingsRefreshBtn: document.getElementById("settingsRefreshBtn"),
    settingsAppName: document.getElementById("settingsAppName"),
    settingsBackendStatus: document.getElementById("settingsBackendStatus"),
    settingsDbStatus: document.getElementById("settingsDbStatus"),
    settingsUploadsStatus: document.getElementById("settingsUploadsStatus"),
    settingsAiStatus: document.getElementById("settingsAiStatus"),
    confirmModal: document.getElementById("confirmModal"),
    confirmModalTitle: document.getElementById("confirmModalTitle"),
    confirmModalMessage: document.getElementById("confirmModalMessage"),
    confirmCancelBtn: document.getElementById("confirmCancelBtn"),
    confirmProceedBtn: document.getElementById("confirmProceedBtn"),
  };

  function toggleMobileSidebar(open) {
    els.sidebar.classList.toggle("open", open);
    els.sidebarBackdrop.classList.toggle("open", open);
  }

  function applyPreferences() {
    const isDark = state.theme === "dark";
    document.documentElement.classList.toggle("dark", isDark);
    document.body.classList.toggle("compact-chat", state.compactChat);

    els.themeButtons.forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.themeChoice === state.theme);
    });
    els.compactToggleBtn.setAttribute("aria-pressed", String(state.compactChat));
    els.compactToggleBtn.textContent = state.compactChat ? "On" : "Off";
  }

  function formatTimestamp(raw) {
    if (!raw) return "";
    return raw.replace("T", " ").slice(0, 16);
  }

  function formatBytes(sizeBytes) {
    if (!sizeBytes || sizeBytes < 1024) {
      return `${Math.max(1, sizeBytes || 0)} B`;
    }
    if (sizeBytes < 1024 * 1024) {
      return `${Math.round(sizeBytes / 1024)} KB`;
    }
    return `${(sizeBytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  function showError(message, retryCallback = null) {
    state.retryAction = retryCallback;
    els.chatErrorText.textContent = message;
    els.chatErrorBanner.classList.remove("hidden");
    els.chatRetryBtn.classList.toggle("hidden", typeof retryCallback !== "function");
  }

  function clearError() {
    state.retryAction = null;
    els.chatErrorBanner.classList.add("hidden");
    els.chatErrorText.textContent = "";
    els.chatRetryBtn.classList.add("hidden");
  }

  function openConfirmModal(title, message, proceedLabel, onConfirm) {
    state.confirmAction = onConfirm;
    els.confirmModalTitle.textContent = title;
    els.confirmModalMessage.textContent = message;
    els.confirmProceedBtn.textContent = proceedLabel;
    els.confirmModal.classList.remove("hidden");
    els.confirmCancelBtn.focus();
  }

  function closeConfirmModal() {
    state.confirmAction = null;
    els.confirmModal.classList.add("hidden");
  }

  function scrollToLatest() {
    requestAnimationFrame(() => {
      els.chatScrollArea.scrollTop = els.chatScrollArea.scrollHeight;
    });
  }

  function navigateTo(viewKey) {
    state.activeView = viewKey;
    els.navItems.forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.view === viewKey);
    });

    els.chatView.classList.remove("active");
    els.resumeBuilderView.classList.remove("active");
    els.resumeAnalyzerView.classList.remove("active");
    els.coverLetterView.classList.remove("active");
    els.jdAnalyzerView.classList.remove("active");
    els.interviewPrepView.classList.remove("active");
    els.moduleView.classList.remove("active");
    els.historyView.classList.remove("active");
    els.profileView.classList.remove("active");
    els.settingsView.classList.remove("active");

    if (viewKey === "chat") {
      els.chatView.classList.add("active");
      els.activeViewLabel.textContent = "AI Chat Assistant";
    } else if (viewKey === "resume-builder") {
      els.resumeBuilderView.classList.add("active");
      els.activeViewLabel.textContent = "Resume Builder";
      if (window.JobNovaResumeBuilder) {
        window.JobNovaResumeBuilder.onOpen();
      }
    } else if (viewKey === "resume-analyzer") {
      els.resumeAnalyzerView.classList.add("active");
      els.activeViewLabel.textContent = "Resume Analyzer";
      if (window.JobNovaResumeAnalyzer) {
        window.JobNovaResumeAnalyzer.onOpen();
      }
    } else if (viewKey === "cover-letter") {
      els.coverLetterView.classList.add("active");
      els.activeViewLabel.textContent = "Cover Letter Generator";
      if (window.JobNovaCoverLetter) {
        window.JobNovaCoverLetter.onOpen();
      }
    } else if (viewKey === "jd-analyzer") {
      els.jdAnalyzerView.classList.add("active");
      els.activeViewLabel.textContent = "Job Description Analyzer";
      if (window.JobNovaJdAnalyzer) {
        window.JobNovaJdAnalyzer.onOpen();
      }
    } else if (viewKey === "interview-prep") {
      els.interviewPrepView.classList.add("active");
      els.activeViewLabel.textContent = "Interview Preparation";
      if (window.JobNovaInterviewPrep) {
        window.JobNovaInterviewPrep.onOpen();
      }
    } else if (viewKey === "history") {
      els.historyView.classList.add("active");
      els.activeViewLabel.textContent = "Chat History";
      renderHistoryTable();
    } else if (viewKey === "profile") {
      els.profileView.classList.add("active");
      els.activeViewLabel.textContent = "Profile & Account";
      if (window.JobNovaAuth) {
        window.JobNovaAuth.onOpenProfile();
      }
    } else if (viewKey === "settings") {
      els.settingsView.classList.add("active");
      els.activeViewLabel.textContent = "Settings";
      checkHealth();
    } else if (MODULES[viewKey]) {
      const mod = MODULES[viewKey];
      state.activeModuleKey = viewKey;
      els.moduleView.classList.add("active");
      els.activeViewLabel.textContent = mod.title;
      els.moduleIconBox.innerHTML = mod.icon;
      els.moduleStageNote.textContent = mod.stageNote;
      els.moduleTitle.textContent = mod.title;
      els.moduleSubtitle.textContent = mod.subtitle;
      els.moduleCapabilities.innerHTML = "";
      mod.capabilities.forEach((item) => {
        const li = document.createElement("li");
        li.textContent = item;
        els.moduleCapabilities.appendChild(li);
      });
    }

    toggleMobileSidebar(false);
  }

  function showWelcomeDashboard() {
    state.activeSessionId = null;
    clearError();
    els.welcomeDashboard.classList.remove("hidden");
    els.threadPanel.classList.add("hidden");
    renderSidebarSessions();
    navigateTo("chat");
  }

  async function checkHealth() {
    els.healthBackend.textContent = "Checking";
    els.healthBackend.className = "health-value";
    try {
      const response = await fetch("/api/health");
      const data = await response.json();
      const ok = response.ok && data.status === "ok";
      const dbOk = Boolean(data.database && data.database.connected);

      els.healthBackend.textContent = ok ? "Connected" : "Degraded";
      els.healthBackend.className = `health-value ${ok ? "ok" : "error"}`;
      els.healthDb.textContent = dbOk ? "SQLite Ready" : "Disconnected";
      els.healthDb.className = `health-value ${dbOk ? "ok" : "error"}`;

      els.settingsAppName.textContent = data.application || "JobNova AI";
      els.settingsBackendStatus.textContent = ok ? "Connected (HTTP 200)" : "Degraded";
      els.settingsDbStatus.textContent = dbOk
        ? `SQLite (${data.database.path || "database/jobnova.db"})`
        : "Disconnected";
      els.settingsUploadsStatus.textContent = data.uploads_ready ? "Ready" : "Unavailable";
      const aiInfo = data.ai_integration || {};
      els.settingsAiStatus.textContent = aiInfo.configured
        ? `Connected (${aiInfo.provider || "ai"}: ${aiInfo.model})`
        : aiInfo.status_message || "AI provider not configured";
    } catch {
      els.healthBackend.textContent = "Offline";
      els.healthBackend.className = "health-value error";
      els.healthDb.textContent = "Unavailable";
      els.healthDb.className = "health-value error";
      els.settingsBackendStatus.textContent = "Offline";
      els.settingsDbStatus.textContent = "Unavailable";
      els.settingsUploadsStatus.textContent = "Unavailable";
      els.settingsAiStatus.textContent = "Unavailable";
    }
  }

  function renderSidebarSessions() {
    const query = (els.sidebarSearchInput.value || "").trim().toLowerCase();
    const filtered = state.sessions.filter((s) =>
      s.title.toLowerCase().includes(query),
    );

    els.sessionCount.textContent = String(state.sessions.length);
    els.sessionsList.innerHTML = "";

    if (filtered.length === 0) {
      const emptyLi = document.createElement("li");
      emptyLi.className = "sessions-empty";
      emptyLi.textContent = state.sessions.length
        ? "No matching conversations."
        : "No saved conversations yet.";
      els.sessionsList.appendChild(emptyLi);
      return;
    }

    filtered.forEach((session) => {
      const li = document.createElement("li");
      li.className = "session-item-row";

      const button = document.createElement("button");
      button.type = "button";
      button.className = "session-btn";
      if (session.id === state.activeSessionId) {
        button.classList.add("active");
      }

      const titleSpan = document.createElement("span");
      titleSpan.className = "session-btn-title";
      titleSpan.textContent = session.title;

      const dateSpan = document.createElement("span");
      dateSpan.className = "session-btn-date";
      dateSpan.textContent = formatTimestamp(session.updated_at || session.created_at);

      button.appendChild(titleSpan);
      button.appendChild(dateSpan);
      button.addEventListener("click", () => loadSession(session.id));

      const deleteBtn = document.createElement("button");
      deleteBtn.type = "button";
      deleteBtn.className = "session-delete-icon-btn";
      deleteBtn.setAttribute("aria-label", `Delete conversation ${session.title}`);
      deleteBtn.title = "Delete conversation";
      deleteBtn.innerHTML =
        '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
      deleteBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        confirmDeleteSession(session);
      });

      li.appendChild(button);
      li.appendChild(deleteBtn);
      els.sessionsList.appendChild(li);
    });
  }

  function renderHistoryTable() {
    const query = (els.historySearchInput.value || "").trim().toLowerCase();
    const filtered = state.sessions.filter((s) =>
      s.title.toLowerCase().includes(query),
    );

    els.historyTableBody.innerHTML = "";

    if (filtered.length === 0) {
      const row = document.createElement("tr");
      const cell = document.createElement("td");
      cell.colSpan = 4;
      cell.className = "history-empty-cell";
      cell.textContent = state.sessions.length
        ? "No matching chat sessions found."
        : "No saved chat sessions yet. Start a New Chat to create one.";
      row.appendChild(cell);
      els.historyTableBody.appendChild(row);
      return;
    }

    filtered.forEach((session) => {
      const row = document.createElement("tr");

      const idCell = document.createElement("td");
      idCell.className = "tabular-nums";
      idCell.textContent = `#${session.id}`;

      const titleCell = document.createElement("td");
      titleCell.className = "title-cell";
      titleCell.textContent = session.title;

      const dateCell = document.createElement("td");
      dateCell.className = "tabular-nums";
      dateCell.textContent = formatTimestamp(session.updated_at || session.created_at);

      const actionCell = document.createElement("td");
      const actionsWrap = document.createElement("div");
      actionsWrap.className = "history-actions";

      const openBtn = document.createElement("button");
      openBtn.type = "button";
      openBtn.className = "btn-secondary btn-compact";
      openBtn.textContent = "Open Chat";
      openBtn.addEventListener("click", () => loadSession(session.id));

      const deleteBtn = document.createElement("button");
      deleteBtn.type = "button";
      deleteBtn.className = "btn-danger-outline btn-compact";
      deleteBtn.textContent = "Delete";
      deleteBtn.addEventListener("click", () => confirmDeleteSession(session));

      actionsWrap.appendChild(openBtn);
      actionsWrap.appendChild(deleteBtn);
      actionCell.appendChild(actionsWrap);

      row.appendChild(idCell);
      row.appendChild(titleCell);
      row.appendChild(dateCell);
      row.appendChild(actionCell);
      els.historyTableBody.appendChild(row);
    });
  }

  async function fetchSessions() {
    try {
      const response = await fetch("/api/sessions");
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const data = await response.json();
      state.sessions = Array.isArray(data.sessions) ? data.sessions : [];
      renderSidebarSessions();
      if (state.activeView === "history") {
        renderHistoryTable();
      }
    } catch {
      showError("Unable to load conversation list from the server.", fetchSessions);
    }
  }

  function appendInlineFormatted(parent, text, depth = 0) {
    if (depth > 4) {
      parent.appendChild(document.createTextNode(text));
      return;
    }
    const tokenPattern =
      /(`[^`]+`|\*\*\*(?=\S)(?:(?!\*\*\*).)*?\S\*\*\*|\*\*(?=\S)(?:(?!\*\*).)*?\S\*\*|\*(?=\S)[^*]*?\S\*)/g;
    let lastIndex = 0;
    let match;

    while ((match = tokenPattern.exec(text)) !== null) {
      if (match.index > lastIndex) {
        parent.appendChild(document.createTextNode(text.slice(lastIndex, match.index)));
      }
      const token = match[0];
      if (token.startsWith("`") && token.endsWith("`")) {
        const code = document.createElement("code");
        code.textContent = token.slice(1, -1);
        parent.appendChild(code);
      } else if (token.startsWith("***") && token.endsWith("***") && token.length > 6) {
        const em = document.createElement("em");
        const strong = document.createElement("strong");
        appendInlineFormatted(strong, token.slice(3, -3), depth + 1);
        em.appendChild(strong);
        parent.appendChild(em);
      } else if (token.startsWith("**") && token.endsWith("**") && token.length > 4) {
        const strong = document.createElement("strong");
        appendInlineFormatted(strong, token.slice(2, -2), depth + 1);
        parent.appendChild(strong);
      } else if (token.startsWith("*") && token.endsWith("*") && token.length > 2) {
        const em = document.createElement("em");
        appendInlineFormatted(em, token.slice(1, -1), depth + 1);
        parent.appendChild(em);
      } else {
        parent.appendChild(document.createTextNode(token));
      }
      lastIndex = tokenPattern.lastIndex;
    }

    if (lastIndex < text.length) {
      parent.appendChild(document.createTextNode(text.slice(lastIndex)));
    }
  }

  function renderFormattedMessage(container, rawText) {
    const lines = String(rawText || "").replace(/\r\n/g, "\n").split("\n");
    let currentList = null;
    let currentListType = null;

    const flushList = () => {
      if (currentList) {
        container.appendChild(currentList);
        currentList = null;
        currentListType = null;
      }
    };

    lines.forEach((line) => {
      const trimmed = line.trim();
      if (!trimmed) {
        flushList();
        return;
      }

      const quoteMatch = trimmed.match(/^>\s?(.*)$/);
      if (quoteMatch) {
        flushList();
        const blockquote = document.createElement("blockquote");
        appendInlineFormatted(blockquote, quoteMatch[1]);
        container.appendChild(blockquote);
        return;
      }

      const headingMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
      if (headingMatch) {
        flushList();
        const level = Math.min(4, headingMatch[1].length + 1);
        const heading = document.createElement(`h${level}`);
        appendInlineFormatted(heading, headingMatch[2]);
        container.appendChild(heading);
        return;
      }

      const ulMatch = trimmed.match(/^[-*]\s+(.+)$/);
      if (ulMatch) {
        if (currentListType !== "ul") {
          flushList();
          currentList = document.createElement("ul");
          currentListType = "ul";
        }
        const li = document.createElement("li");
        appendInlineFormatted(li, ulMatch[1]);
        currentList.appendChild(li);
        return;
      }

      const olMatch = trimmed.match(/^\d+\.\s+(.+)$/);
      if (olMatch) {
        if (currentListType !== "ol") {
          flushList();
          currentList = document.createElement("ol");
          currentListType = "ol";
        }
        const li = document.createElement("li");
        appendInlineFormatted(li, olMatch[1]);
        currentList.appendChild(li);
        return;
      }

      flushList();
      const para = document.createElement("p");
      appendInlineFormatted(para, line);
      container.appendChild(para);
    });

    flushList();
  }

  function createMessageNode(msg) {
    const isUser = msg.role === "user";
    const row = document.createElement("div");
    row.className = `message-row ${isUser ? "user" : "assistant"}`;

    const avatar = document.createElement("div");
    avatar.className = isUser ? "avatar-user" : "avatar-assistant";
    avatar.setAttribute("aria-hidden", "true");
    if (isUser) {
      avatar.textContent = "You";
    } else {
      avatar.innerHTML =
        '<svg width="16" height="16" viewBox="0 0 32 32" fill="none"><path d="M16 6.5L18.3 12.7L24.5 15L18.3 17.3L16 23.5L13.7 17.3L7.5 15L13.7 12.7L16 6.5Z" fill="#FFFFFF"/></svg>';
    }

    const card = document.createElement("article");
    card.className = "message-card";

    const header = document.createElement("div");
    header.className = "message-header";

    const roleLabel = document.createElement("span");
    roleLabel.className = "message-role";
    roleLabel.textContent = isUser ? "You" : "JobNova AI";

    const timeLabel = document.createElement("span");
    timeLabel.className = "message-time tabular-nums";
    timeLabel.textContent = formatTimestamp(msg.created_at);

    header.appendChild(roleLabel);
    header.appendChild(timeLabel);
    card.appendChild(header);

    if (isUser) {
      const body = document.createElement("p");
      body.className = "message-body";
      body.textContent = msg.content;
      card.appendChild(body);
    } else {
      const richBody = document.createElement("div");
      richBody.className = "message-rich";
      renderFormattedMessage(richBody, msg.content);
      card.appendChild(richBody);
    }

    if (msg.attachment_name) {
      const attachmentRef = document.createElement("div");
      attachmentRef.className = "message-attachment-ref";
      attachmentRef.textContent = `Attachment reference: ${msg.attachment_name} (${formatBytes(msg.attachment_size)})`;
      card.appendChild(attachmentRef);
    }

    row.appendChild(avatar);
    row.appendChild(card);
    return row;
  }

  function renderMessages(session, messages) {
    els.welcomeDashboard.classList.add("hidden");
    els.threadPanel.classList.remove("hidden");
    els.threadTitle.textContent = session.title;
    els.threadMeta.textContent = `Conversation #${session.id} · ${messages.length} message${messages.length === 1 ? "" : "s"}`;
    els.messagesList.innerHTML = "";

    if (!messages.length) {
      const emptyHint = createMessageNode({
        role: "assistant",
        content:
          "This conversation is ready. Ask me about career paths, resumes, cover letters, job descriptions, or interview preparation!",
        created_at: session.created_at,
      });
      els.messagesList.appendChild(emptyHint);
    } else {
      messages.forEach((msg) => {
        els.messagesList.appendChild(createMessageNode(msg));
      });
    }

    scrollToLatest();
  }

  async function loadSession(sessionId) {
    if (state.isLoadingSession) return;
    clearError();
    navigateTo("chat");
    els.welcomeDashboard.classList.add("hidden");
    els.threadPanel.classList.remove("hidden");
    els.threadLoadingIndicator.classList.remove("hidden");
    state.isLoadingSession = true;

    try {
      const response = await fetch(`/api/sessions/${sessionId}/messages`);
      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.error || `Could not load conversation (HTTP ${response.status}).`);
      }
      const data = await response.json();
      state.activeSessionId = sessionId;
      renderSidebarSessions();
      renderMessages(data.session, data.messages || []);
    } catch (err) {
      showError(err.message || "Failed to load conversation.", () => loadSession(sessionId));
    } finally {
      state.isLoadingSession = false;
      els.threadLoadingIndicator.classList.add("hidden");
    }
  }

  async function createSession(initialTitle = "New Career Chat") {
    const response = await fetch("/api/sessions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: initialTitle }),
    });
    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      throw new Error(errData.error || "Unable to create a new conversation.");
    }
    const data = await response.json();
    const created = data.session;
    state.activeSessionId = created.id;
    await fetchSessions();
    renderMessages(created, []);
    return created;
  }

  async function deleteSessionById(sessionId) {
    clearError();
    try {
      const response = await fetch(`/api/sessions/${sessionId}`, {
        method: "DELETE",
      });
      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.error || "Unable to delete conversation.");
      }
      if (state.activeSessionId === sessionId) {
        state.activeSessionId = null;
        els.welcomeDashboard.classList.remove("hidden");
        els.threadPanel.classList.add("hidden");
      }
      await fetchSessions();
    } catch (err) {
      showError(err.message || "Failed to delete conversation.", () => deleteSessionById(sessionId));
    }
  }

  async function clearSessionMessagesById(sessionId) {
    clearError();
    try {
      const response = await fetch(`/api/sessions/${sessionId}/messages`, {
        method: "DELETE",
      });
      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.error || "Unable to clear conversation.");
      }
      await loadSession(sessionId);
      await fetchSessions();
    } catch (err) {
      showError(err.message || "Failed to clear conversation.", () => clearSessionMessagesById(sessionId));
    }
  }

  function confirmDeleteSession(session) {
    openConfirmModal(
      "Delete Conversation",
      `Delete "${session.title}" and all of its saved messages? This action cannot be undone.`,
      "Delete",
      () => deleteSessionById(session.id),
    );
  }

  function confirmClearActiveSession() {
    if (!state.activeSessionId) return;
    const current = state.sessions.find((s) => s.id === state.activeSessionId);
    const title = current ? current.title : "this conversation";
    openConfirmModal(
      "Clear Conversation",
      `Remove all messages from "${title}" while keeping the conversation thread?`,
      "Clear Messages",
      () => clearSessionMessagesById(state.activeSessionId),
    );
  }

  function clearAttachment() {
    state.pendingAttachment = null;
    els.fileAttachmentInput.value = "";
    els.attachmentPreview.classList.add("hidden");
    els.attachmentName.textContent = "";
  }

  function validateSelectedFile(file) {
    if (!file) return null;
    const lowerName = file.name.toLowerCase();
    const hasValidExt = ALLOWED_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
    if (!hasValidExt) {
      return "Unsupported file format. Please select a PDF, DOCX, or TXT file.";
    }
    if (file.type && !ALLOWED_MIME_TYPES.includes(file.type.toLowerCase())) {
      return "Unsupported file MIME type. Allowed formats: PDF, DOCX, TXT.";
    }
    if (file.size <= 0) {
      return "The selected file is empty.";
    }
    if (file.size > MAX_ATTACHMENT_BYTES) {
      return "Selected file exceeds the 5 MB size limit.";
    }
    return null;
  }

  async function sendMessagePayload(rawText, attachmentMeta) {
    if (state.isSending) return;
    clearError();
    state.isSending = true;
    els.sendBtn.disabled = true;
    els.messageInput.readOnly = true;
    els.typingIndicator.classList.remove("hidden");
    scrollToLatest();

    try {
      if (!state.activeSessionId) {
        await createSession("New Career Chat");
      }

      const response = await fetch(`/api/sessions/${state.activeSessionId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content: rawText,
          attachment: attachmentMeta,
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.error || `Message submission failed (HTTP ${response.status}).`);
      }

      els.messageInput.value = "";
      els.messageInput.style.height = "auto";
      clearAttachment();

      await loadSession(state.activeSessionId);
      await fetchSessions();
    } catch (err) {
      showError(
        err.message || "Could not send message. Please check your connection and retry.",
        () => sendMessagePayload(rawText, attachmentMeta),
      );
    } finally {
      state.isSending = false;
      els.typingIndicator.classList.add("hidden");
      els.sendBtn.disabled = false;
      els.messageInput.readOnly = false;
      els.messageInput.focus();
    }
  }

  async function handleMessageSubmit(event) {
    event.preventDefault();
    if (state.isSending) return;

    const rawText = els.messageInput.value.trim();
    if (!rawText) {
      showError("Please enter a message before sending.");
      els.messageInput.focus();
      return;
    }

    const attachmentMeta = state.pendingAttachment
      ? { ...state.pendingAttachment }
      : null;

    await sendMessagePayload(rawText, attachmentMeta);
  }

  function bindEvents() {
    els.mobileMenuBtn.addEventListener("click", () => toggleMobileSidebar(true));
    els.mobileCloseBtn.addEventListener("click", () => toggleMobileSidebar(false));
    els.sidebarBackdrop.addEventListener("click", () => toggleMobileSidebar(false));

    els.brandHomeLink.addEventListener("click", (event) => {
      event.preventDefault();
      showWelcomeDashboard();
    });

    els.dashboardHomeBtn.addEventListener("click", showWelcomeDashboard);
    els.backToDashboardBtn.addEventListener("click", showWelcomeDashboard);
    els.moduleBackBtn.addEventListener("click", showWelcomeDashboard);

    els.clearChatBtn.addEventListener("click", confirmClearActiveSession);
    els.deleteChatBtn.addEventListener("click", () => {
      if (!state.activeSessionId) return;
      const current = state.sessions.find((s) => s.id === state.activeSessionId);
      if (current) confirmDeleteSession(current);
    });

    els.navItems.forEach((btn) => {
      btn.addEventListener("click", () => navigateTo(btn.dataset.view));
    });

    els.quickCards.forEach((card) => {
      card.addEventListener("click", () => {
        const target = card.dataset.targetView;
        if (target) navigateTo(target);
      });
    });

    els.moduleToChatBtn.addEventListener("click", () => {
      const mod = MODULES[state.activeModuleKey];
      navigateTo("chat");
      if (mod && mod.prompt) {
        els.messageInput.value = mod.prompt;
        els.messageInput.style.height = "auto";
        els.messageInput.style.height = `${Math.min(els.messageInput.scrollHeight, 140)}px`;
      }
      els.messageInput.focus();
    });

    const handleNewChat = async () => {
      if (state.isSending) return;
      clearError();
      navigateTo("chat");
      try {
        await createSession("New Career Chat");
        els.messageInput.focus();
      } catch (err) {
        showError(err.message || "Unable to start a new conversation.", handleNewChat);
      }
    };

    els.newChatBtn.addEventListener("click", handleNewChat);
    els.historyNewChatBtn.addEventListener("click", handleNewChat);

    els.attachBtn.addEventListener("click", () => {
      els.fileAttachmentInput.click();
    });

    els.fileAttachmentInput.addEventListener("change", () => {
      const file = els.fileAttachmentInput.files && els.fileAttachmentInput.files[0];
      if (!file) return;

      const validationError = validateSelectedFile(file);
      if (validationError) {
        clearAttachment();
        showError(validationError);
        return;
      }

      clearError();
      state.pendingAttachment = {
        name: file.name,
        type: file.type || "",
        size: file.size,
      };
      els.attachmentName.textContent = `Selected: ${file.name} (${formatBytes(file.size)}) — document parsing connects in a later stage`;
      els.attachmentPreview.classList.remove("hidden");
    });

    els.removeAttachmentBtn.addEventListener("click", clearAttachment);

    els.messageInput.addEventListener("input", () => {
      els.messageInput.style.height = "auto";
      els.messageInput.style.height = `${Math.min(els.messageInput.scrollHeight, 140)}px`;
    });

    els.messageInput.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        if (!state.isSending) {
          els.chatForm.requestSubmit();
        }
      }
    });

    els.chatForm.addEventListener("submit", handleMessageSubmit);

    els.chatRetryBtn.addEventListener("click", () => {
      if (typeof state.retryAction === "function") {
        const action = state.retryAction;
        clearError();
        action();
      }
    });

    els.chatErrorDismissBtn.addEventListener("click", clearError);

    els.sidebarSearchInput.addEventListener("input", renderSidebarSessions);
    els.historySearchInput.addEventListener("input", renderHistoryTable);
    els.settingsRefreshBtn.addEventListener("click", checkHealth);

    els.confirmCancelBtn.addEventListener("click", closeConfirmModal);
    els.confirmProceedBtn.addEventListener("click", async () => {
      const fn = state.confirmAction;
      closeConfirmModal();
      if (typeof fn === "function") {
        await fn();
      }
    });
    els.confirmModal.addEventListener("click", (event) => {
      if (event.target === els.confirmModal) {
        closeConfirmModal();
      }
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !els.confirmModal.classList.contains("hidden")) {
        closeConfirmModal();
      }
    });

    els.themeButtons.forEach((btn) => {
      btn.addEventListener("click", () => {
        state.theme = btn.dataset.themeChoice || "light";
        localStorage.setItem("jobnova_theme", state.theme);
        applyPreferences();
      });
    });

    els.compactToggleBtn.addEventListener("click", () => {
      state.compactChat = !state.compactChat;
      localStorage.setItem("jobnova_compact", String(state.compactChat));
      applyPreferences();
    });
  }

  applyPreferences();
  bindEvents();
  if (window.JobNovaAuth) {
    window.JobNovaAuth.init(openConfirmModal, navigateTo);
  }
  if (window.JobNovaResumeBuilder) {
    window.JobNovaResumeBuilder.init(openConfirmModal);
  }
  if (window.JobNovaResumeAnalyzer) {
    window.JobNovaResumeAnalyzer.init(openConfirmModal);
  }
  if (window.JobNovaCoverLetter) {
    window.JobNovaCoverLetter.init(openConfirmModal);
  }
  if (window.JobNovaJdAnalyzer) {
    window.JobNovaJdAnalyzer.init(openConfirmModal);
  }
  if (window.JobNovaInterviewPrep) {
    window.JobNovaInterviewPrep.init(openConfirmModal);
  }

  window.addEventListener("jobnova:auth-changed", (event) => {
    const isAuth = Boolean(event.detail && event.detail.authenticated);
    if (isAuth) {
      showWelcomeDashboard();
      fetchSessions();
    } else {
      state.sessions = [];
      state.activeSessionId = null;
      state.pendingAttachment = null;
      clearAttachment();
      els.messagesList.innerHTML = "";
      renderSidebarSessions();
      renderHistoryTable();
      showWelcomeDashboard();
    }
  });

  checkHealth();
  if (window.JobNovaAuth && window.JobNovaAuth.isAuthenticated()) {
    fetchSessions();
  }
})();
