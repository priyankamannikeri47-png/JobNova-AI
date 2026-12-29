(() => {
  "use strict";

  const MAX_RESUME_BYTES = 5 * 1024 * 1024;
  const ALLOWED_EXTENSIONS = [".pdf", ".docx"];
  const ALLOWED_MIMES = [
    "application/pdf",
    "application/x-pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/octet-stream",
    "application/zip",
  ];

  const raState = {
    selectedFile: null,
    isAnalyzing: false,
    activeAnalysis: null,
    // Keep per-document access tokens strictly in JS memory for this session
    sessionRecords: [], // { id, originalFilename, readinessLevel, createdAt, accessToken }
    confirmOpener: null,
  };

  const els = {
    dropzone: document.getElementById("raDropzone"),
    fileInput: document.getElementById("raFileInput"),
    browseBtn: document.getElementById("raBrowseBtn"),
    selectedFileBox: document.getElementById("raSelectedFileBox"),
    selectedFileName: document.getElementById("raSelectedFileName"),
    selectedFileMeta: document.getElementById("raSelectedFileMeta"),
    clearFileBtn: document.getElementById("raClearFileBtn"),
    targetRoleInput: document.getElementById("raTargetRoleInput"),
    analyzeBtn: document.getElementById("raAnalyzeBtn"),
    statusBanner: document.getElementById("raStatusBanner"),
    statusText: document.getElementById("raStatusText"),
    bannerDismissBtn: document.getElementById("raBannerDismissBtn"),
    savedSelect: document.getElementById("raSavedSelect"),
    deleteBtn: document.getElementById("raDeleteBtn"),
    loadingBox: document.getElementById("raLoadingBox"),
    emptyState: document.getElementById("raEmptyState"),
    reportRoot: document.getElementById("raReportRoot"),
    fileMetaLine: document.getElementById("raFileMetaLine"),
    readinessBadge: document.getElementById("raReadinessBadge"),
    disclaimerText: document.getElementById("raDisclaimerText"),
    overviewSummary: document.getElementById("raOverviewSummary"),
    wordCountNote: document.getElementById("raWordCountNote"),
    strengthsList: document.getElementById("raStrengthsList"),
    sectionsGrid: document.getElementById("raSectionsGrid"),
    missingList: document.getElementById("raMissingList"),
    contactSignalsRow: document.getElementById("raContactSignalsRow"),
    contactReviewBody: document.getElementById("raContactReviewBody"),
    educationReviewBody: document.getElementById("raEducationReviewBody"),
    skillsReviewBody: document.getElementById("raSkillsReviewBody"),
    projectReviewBody: document.getElementById("raProjectReviewBody"),
    experienceReviewBody: document.getElementById("raExperienceReviewBody"),
    grammarList: document.getElementById("raGrammarList"),
    unclearList: document.getElementById("raUnclearList"),
    suggestionsList: document.getElementById("raSuggestionsList"),
    checklistEl: document.getElementById("raChecklist"),
  };

  function showBanner(msg, type = "info") {
    els.statusText.textContent = msg;
    els.statusBanner.classList.remove("hidden", "is-error", "is-success");
    if (type === "error") els.statusBanner.classList.add("is-error");
    if (type === "success") els.statusBanner.classList.add("is-success");
  }

  function hideBanner() {
    els.statusBanner.classList.add("hidden");
    els.statusText.textContent = "";
    els.statusBanner.classList.remove("is-error", "is-success");
  }

  function formatBytes(bytes) {
    if (!bytes || bytes < 1024) return `${Math.max(1, bytes || 0)} B`;
    if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  function validateFile(file) {
    if (!file) return "Please choose a PDF or DOCX resume file.";
    const lower = file.name.toLowerCase();
    if (!ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext))) {
      return "Unsupported format. Please upload a PDF (.pdf) or DOCX (.docx) resume.";
    }
    if (file.type && !ALLOWED_MIMES.includes(file.type.toLowerCase())) {
      return "Unsupported file MIME type. Allowed formats: PDF, DOCX.";
    }
    if (file.size <= 0) {
      return "The selected file is empty.";
    }
    if (file.size > MAX_RESUME_BYTES) {
      return "Selected file exceeds the 5 MB limit.";
    }
    return null;
  }

  function setSelectedFile(file) {
    if (!file) {
      raState.selectedFile = null;
      els.fileInput.value = "";
      els.selectedFileBox.classList.add("hidden");
      els.selectedFileName.textContent = "";
      els.selectedFileMeta.textContent = "";
      els.analyzeBtn.disabled = true;
      return;
    }

    const err = validateFile(file);
    if (err) {
      setSelectedFile(null);
      showBanner(err, "error");
      return;
    }

    hideBanner();
    raState.selectedFile = file;
    els.selectedFileName.textContent = file.name;
    els.selectedFileMeta.textContent = `${formatBytes(file.size)} · Ready for secure text extraction`;
    els.selectedFileBox.classList.remove("hidden");
    els.analyzeBtn.disabled = raState.isAnalyzing;
  }

  function setAnalyzing(busy) {
    raState.isAnalyzing = busy;
    els.analyzeBtn.disabled = busy || !raState.selectedFile;
    els.analyzeBtn.textContent = busy ? "Analyzing Resume..." : "Analyze Resume";
    els.loadingBox.classList.toggle("hidden", !busy);
  }

  function refreshSavedSelect() {
    els.savedSelect.innerHTML = "";
    const defaultOpt = document.createElement("option");
    defaultOpt.value = "";
    defaultOpt.textContent = raState.sessionRecords.length
      ? `Saved Analyses (${raState.sessionRecords.length})`
      : "No saved analyses yet";
    els.savedSelect.appendChild(defaultOpt);

    raState.sessionRecords.forEach((rec) => {
      const opt = document.createElement("option");
      opt.value = String(rec.id);
      opt.textContent = `${rec.originalFilename} · ${rec.readinessLevel || "Reviewed"}`;
      els.savedSelect.appendChild(opt);
    });

    const activeId = raState.activeAnalysis ? String(raState.activeAnalysis.id) : "";
    els.savedSelect.value = activeId;
    els.deleteBtn.classList.toggle("hidden", !activeId);
  }

  async function fetchUserAnalyses() {
    if (!window.JobNovaAuth || !window.JobNovaAuth.isAuthenticated()) return;
    try {
      const res = await fetch("/api/analyzer/analyses");
      if (!res.ok) return;
      const data = await res.json().catch(() => ({}));
      raState.sessionRecords = Array.isArray(data.analyses) ? data.analyses : [];
      refreshSavedSelect();
    } catch {
      // Ignore transient load error
    }
  }

  function renderReviewSection(container, reviewObj, extraChips = null) {
    container.innerHTML = "";
    if (!reviewObj) return;

    const statusBadge = document.createElement("span");
    const statusText = reviewObj.status || "Reviewed";
    const norm = statusText.toLowerCase();
    let tone = "neutral";
    if (norm.includes("strong") || norm.includes("complete")) tone = "good";
    else if (norm.includes("missing")) tone = "bad";
    else if (norm.includes("need")) tone = "warn";
    statusBadge.className = `ra-status-badge tone-${tone}`;
    statusBadge.textContent = statusText;
    container.appendChild(statusBadge);

    if (Array.isArray(extraChips) && extraChips.length) {
      const chipsWrap = document.createElement("div");
      chipsWrap.className = "ra-skill-tags";
      extraChips.forEach((skill) => {
        const chip = document.createElement("span");
        chip.className = "ra-skill-tag";
        chip.textContent = skill;
        chipsWrap.appendChild(chip);
      });
      container.appendChild(chipsWrap);
    }

    const addGroup = (title, items) => {
      if (!Array.isArray(items) || !items.length) return;
      const subTitle = document.createElement("p");
      subTitle.className = "ra-sublabel";
      subTitle.textContent = title;
      container.appendChild(subTitle);

      const ul = document.createElement("ul");
      ul.className = "ra-bullet-list";
      items.forEach((txt) => {
        const li = document.createElement("li");
        li.textContent = txt;
        ul.appendChild(li);
      });
      container.appendChild(ul);
    };

    addGroup("Observations", reviewObj.observations);
    addGroup("Recommendations", reviewObj.recommendations);
  }

  function renderReport(analysis) {
    if (!analysis || !analysis.report) {
      els.emptyState.classList.remove("hidden");
      els.reportRoot.classList.add("hidden");
      refreshSavedSelect();
      return;
    }

    const r = analysis.report;
    els.emptyState.classList.add("hidden");
    els.reportRoot.classList.remove("hidden");

    const roleNote = analysis.targetRole ? ` · Focus: ${analysis.targetRole}` : "";
    els.fileMetaLine.textContent = `${analysis.originalFilename} (${formatBytes(analysis.fileSizeBytes)}) · ${analysis.wordCount || 0} words${roleNote}`;

    const readiness = (r.overview && r.overview.readinessLevel) || "Developing";
    els.readinessBadge.textContent = readiness;
    els.readinessBadge.className = "ra-readiness-pill";
    if (readiness === "Well-Structured" || readiness === "Strong Foundation") {
      els.readinessBadge.classList.add("tone-good");
    } else if (readiness === "Needs Significant Work") {
      els.readinessBadge.classList.add("tone-bad");
    } else {
      els.readinessBadge.classList.add("tone-warn");
    }

    els.disclaimerText.textContent =
      (r.overview && r.overview.transparencyDisclaimer) ||
      "This review assesses structure, clarity, and completeness only and does not guarantee employment.";
    els.overviewSummary.textContent = (r.overview && r.overview.summary) || "";
    els.wordCountNote.textContent = (r.overview && r.overview.wordCountAssessment) || "";

    els.strengthsList.innerHTML = "";
    const strengths = (r.overview && r.overview.strengths) || [];
    if (!strengths.length) {
      const li = document.createElement("li");
      li.textContent = "No specific strengths noted; review section recommendations below.";
      els.strengthsList.appendChild(li);
    } else {
      strengths.forEach((s) => {
        const li = document.createElement("li");
        li.textContent = s;
        els.strengthsList.appendChild(li);
      });
    }

    // Section Completeness
    els.sectionsGrid.innerHTML = "";
    (r.sectionsDetected || []).forEach((sec) => {
      const row = document.createElement("div");
      row.className = "ra-section-pill-card";

      const head = document.createElement("div");
      head.className = "ra-section-pill-head";
      const nameSpan = document.createElement("span");
      nameSpan.className = "ra-section-pill-name";
      nameSpan.textContent = sec.name;

      const badge = document.createElement("span");
      const st = (sec.status || "Incomplete").toLowerCase();
      const tone = st === "present" ? "good" : st === "missing" ? "bad" : "warn";
      badge.className = `ra-status-badge tone-${tone}`;
      badge.textContent = sec.status;

      head.appendChild(nameSpan);
      head.appendChild(badge);
      row.appendChild(head);

      if (sec.note) {
        const note = document.createElement("p");
        note.className = "ra-section-pill-note";
        note.textContent = sec.note;
        row.appendChild(note);
      }
      els.sectionsGrid.appendChild(row);
    });

    els.missingList.innerHTML = "";
    const missing = r.missingOrIncompleteSections || [];
    if (!missing.length) {
      const li = document.createElement("li");
      li.textContent = "All major core resume sections appear present.";
      els.missingList.appendChild(li);
    } else {
      missing.forEach((item) => {
        const li = document.createElement("li");
        li.textContent = item;
        els.missingList.appendChild(li);
      });
    }

    // Structural contact signals (booleans only - never raw PII)
    els.contactSignalsRow.innerHTML = "";
    const sig = r.contactSignals || {};
    [
      ["Email Detected", Boolean(sig.hasEmail)],
      ["Phone Detected", Boolean(sig.hasPhone)],
      ["LinkedIn Link", Boolean(sig.hasLinkedIn)],
      ["GitHub Link", Boolean(sig.hasGitHub)],
      ["Portfolio Link", Boolean(sig.hasPortfolioUrl)],
    ].forEach(([label, present]) => {
      const chip = document.createElement("span");
      chip.className = `ra-signal-chip ${present ? "is-yes" : "is-no"}`;
      chip.textContent = `${label}: ${present ? "Yes" : "No"}`;
      els.contactSignalsRow.appendChild(chip);
    });

    renderReviewSection(els.contactReviewBody, r.contactReview);
    renderReviewSection(els.educationReviewBody, r.educationReview);
    renderReviewSection(
      els.skillsReviewBody,
      r.skillsReview,
      (r.skillsReview && r.skillsReview.highlightedSkills) || [],
    );
    renderReviewSection(els.projectReviewBody, r.projectReview);
    renderReviewSection(els.experienceReviewBody, r.experienceReview);

    // Grammar & Wording
    els.grammarList.innerHTML = "";
    const grammar = r.grammarAndWording || [];
    if (!grammar.length) {
      const p = document.createElement("p");
      p.className = "ra-muted-note";
      p.textContent = "No major grammar or phrasing errors were flagged in the extracted text.";
      els.grammarList.appendChild(p);
    } else {
      grammar.forEach((g) => {
        const card = document.createElement("div");
        card.className = "ra-rewrite-card";

        const title = document.createElement("div");
        title.className = "ra-rewrite-title";
        title.textContent = g.issue || "Wording Improvement";
        card.appendChild(title);

        if (g.originalExcerpt) {
          const orig = document.createElement("p");
          orig.className = "ra-rewrite-orig";
          orig.textContent = `Current: "${g.originalExcerpt}"`;
          card.appendChild(orig);
        }
        if (g.suggestedRewrite) {
          const sug = document.createElement("p");
          sug.className = "ra-rewrite-sug";
          sug.textContent = `Suggested: "${g.suggestedRewrite}"`;
          card.appendChild(sug);
        }
        if (g.explanation) {
          const exp = document.createElement("p");
          exp.className = "ra-rewrite-exp";
          exp.textContent = g.explanation;
          card.appendChild(exp);
        }
        els.grammarList.appendChild(card);
      });
    }

    // Unclear Descriptions
    els.unclearList.innerHTML = "";
    const unclear = r.unclearDescriptions || [];
    if (!unclear.length) {
      const p = document.createElement("p");
      p.className = "ra-muted-note";
      p.textContent = "No overly vague descriptions flagged.";
      els.unclearList.appendChild(p);
    } else {
      unclear.forEach((u) => {
        const card = document.createElement("div");
        card.className = "ra-rewrite-card";

        const head = document.createElement("div");
        head.className = "ra-rewrite-title";
        head.textContent = u.section ? `${u.section}: ${u.issue}` : u.issue;
        card.appendChild(head);

        if (u.clarificationPrompt) {
          const prompt = document.createElement("p");
          prompt.className = "ra-rewrite-exp";
          prompt.textContent = `How to clarify: ${u.clarificationPrompt}`;
          card.appendChild(prompt);
        }
        els.unclearList.appendChild(card);
      });
    }

    // Improvement Suggestions
    els.suggestionsList.innerHTML = "";
    const suggestions = r.improvementSuggestions || [];
    suggestions.forEach((s) => {
      const row = document.createElement("div");
      row.className = "ra-suggestion-row";

      const prio = document.createElement("span");
      const pLevel = (s.priority || "Medium").toLowerCase();
      prio.className = `ra-priority-badge prio-${pLevel}`;
      prio.textContent = s.priority || "Medium";

      const body = document.createElement("div");
      const area = document.createElement("strong");
      area.textContent = s.area ? `${s.area}: ` : "";
      const text = document.createElement("span");
      text.textContent = s.recommendation || "";
      body.appendChild(area);
      body.appendChild(text);

      row.appendChild(prio);
      row.appendChild(body);
      els.suggestionsList.appendChild(row);
    });

    // Actionable Checklist
    els.checklistEl.innerHTML = "";
    (r.actionableChecklist || []).forEach((item) => {
      const li = document.createElement("li");
      li.textContent = item;
      els.checklistEl.appendChild(li);
    });

    refreshSavedSelect();
  }

  async function uploadAndAnalyze() {
    if (raState.isAnalyzing) return;
    if (!raState.selectedFile) {
      showBanner("Please select a PDF or DOCX resume file first.", "error");
      return;
    }

    const validationErr = validateFile(raState.selectedFile);
    if (validationErr) {
      showBanner(validationErr, "error");
      return;
    }

    hideBanner();
    setAnalyzing(true);

    try {
      const formData = new FormData();
      formData.append("file", raState.selectedFile);
      formData.append("targetRole", (els.targetRoleInput.value || "").trim());

      const response = await fetch("/api/analyzer/upload", {
        method: "POST",
        body: formData,
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload.analysis) {
        throw new Error(payload.error || `Resume analysis failed (HTTP ${response.status}).`);
      }

      raState.activeAnalysis = payload.analysis;
      raState.sessionRecords = [
        payload.analysis,
        ...raState.sessionRecords.filter((r) => r.id !== payload.analysis.id),
      ];

      renderReport(payload.analysis);
      showBanner("Resume analyzed securely. Personal contact details were masked before AI review.", "success");
    } catch (err) {
      showBanner(err.message || "Unable to analyze uploaded resume.", "error");
    } finally {
      setAnalyzing(false);
    }
  }

  async function loadSessionAnalysis(analysisId) {
    if (!analysisId) {
      raState.activeAnalysis = null;
      renderReport(null);
      return;
    }

    hideBanner();
    try {
      const response = await fetch(`/api/analyzer/analyses/${analysisId}`);
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload.analysis) {
        throw new Error(payload.error || "Unable to load analysis.");
      }
      raState.activeAnalysis = payload.analysis;
      renderReport(payload.analysis);
    } catch (err) {
      showBanner(err.message || "Unable to load selected analysis.", "error");
    }
  }

  async function deleteActiveAnalysis() {
    if (!raState.activeAnalysis) return;
    const id = raState.activeAnalysis.id;

    try {
      const response = await fetch(`/api/analyzer/analyses/${id}`, {
        method: "DELETE",
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload.error || "Unable to delete uploaded resume and analysis.");
      }
      raState.sessionRecords = raState.sessionRecords.filter((r) => r.id !== id);
      raState.activeAnalysis = null;
      renderReport(null);
      showBanner("Uploaded file and analysis record permanently deleted.", "success");
    } catch (err) {
      showBanner(err.message || "Failed to delete analysis record.", "error");
    }
  }

  function bindEvents() {
    els.bannerDismissBtn.addEventListener("click", hideBanner);
    els.browseBtn.addEventListener("click", () => els.fileInput.click());
    els.dropzone.addEventListener("click", (e) => {
      if (e.target !== els.browseBtn) els.fileInput.click();
    });
    els.dropzone.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        els.fileInput.click();
      }
    });

    els.dropzone.addEventListener("dragover", (e) => {
      e.preventDefault();
      els.dropzone.classList.add("is-dragover");
    });
    els.dropzone.addEventListener("dragleave", () => {
      els.dropzone.classList.remove("is-dragover");
    });
    els.dropzone.addEventListener("drop", (e) => {
      e.preventDefault();
      els.dropzone.classList.remove("is-dragover");
      const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (file) setSelectedFile(file);
    });

    els.fileInput.addEventListener("change", () => {
      const file = els.fileInput.files && els.fileInput.files[0];
      if (file) setSelectedFile(file);
    });

    els.clearFileBtn.addEventListener("click", () => {
      hideBanner();
      setSelectedFile(null);
    });

    els.analyzeBtn.addEventListener("click", uploadAndAnalyze);
    els.savedSelect.addEventListener("change", () => loadSessionAnalysis(els.savedSelect.value));

    els.deleteBtn.addEventListener("click", () => {
      if (!raState.activeAnalysis) return;
      const name = raState.activeAnalysis.originalFilename;
      if (typeof raState.confirmOpener === "function") {
        raState.confirmOpener(
          "Delete Stored Resume & Analysis",
          `Permanently remove "${name}" and its analysis report from the server?`,
          "Delete",
          deleteActiveAnalysis,
        );
      } else {
        deleteActiveAnalysis();
      }
    });
  }

  window.JobNovaResumeAnalyzer = {
    init(openConfirmModal) {
      raState.confirmOpener = openConfirmModal;
      bindEvents();
      window.addEventListener("jobnova:auth-changed", (event) => {
        if (event.detail && event.detail.authenticated) {
          fetchUserAnalyses();
        } else {
          raState.sessionRecords = [];
          raState.activeAnalysis = null;
          setSelectedFile(null);
          hideBanner();
          renderReport(null);
        }
      });
      refreshSavedSelect();
      if (window.JobNovaAuth && window.JobNovaAuth.isAuthenticated()) {
        fetchUserAnalyses();
      }
    },
    onOpen() {
      fetchUserAnalyses();
    },
  };
})();
