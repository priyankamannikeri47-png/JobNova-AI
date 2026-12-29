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

  const jdState = {
    selectedFile: null,
    isAnalyzing: false,
    activeId: null,
    savedList: [],
    confirmOpener: null,
  };

  const els = {
    savedSelect: document.getElementById("jdSavedSelect"),
    newBtn: document.getElementById("jdNewBtn"),
    deleteBtn: document.getElementById("jdDeleteBtn"),
    statusBanner: document.getElementById("jdStatusBanner"),
    statusText: document.getElementById("jdStatusText"),
    bannerDismissBtn: document.getElementById("jdBannerDismissBtn"),
    inputText: document.getElementById("jdInputText"),
    resumeInput: document.getElementById("jdResumeInput"),
    browseResumeBtn: document.getElementById("jdBrowseResumeBtn"),
    selectedResumeBox: document.getElementById("jdSelectedResumeBox"),
    selectedResumeName: document.getElementById("jdSelectedResumeName"),
    selectedResumeMeta: document.getElementById("jdSelectedResumeMeta"),
    clearResumeBtn: document.getElementById("jdClearResumeBtn"),
    analyzeBtn: document.getElementById("jdAnalyzeBtn"),
    loadingBox: document.getElementById("jdLoadingBox"),
    emptyState: document.getElementById("jdEmptyState"),
    reportRoot: document.getElementById("jdReportRoot"),
    resultTitle: document.getElementById("jdResultTitle"),
    expLevelBadge: document.getElementById("jdExpLevelBadge"),
    companyInfo: document.getElementById("jdCompanyInfo"),
    metaLine: document.getElementById("jdMetaLine"),
    matchSummary: document.getElementById("jdMatchSummary"),
    comparisonGrid: document.getElementById("jdComparisonGrid"),
    demonstratedList: document.getElementById("jdDemonstratedList"),
    developList: document.getElementById("jdDevelopList"),
    learningList: document.getElementById("jdLearningList"),
    prioritySkillsList: document.getElementById("jdPrioritySkillsList"),
    techSkillsList: document.getElementById("jdTechSkillsList"),
    softSkillsList: document.getElementById("jdSoftSkillsList"),
    keywordsList: document.getElementById("jdKeywordsList"),
    qualificationsList: document.getElementById("jdQualificationsList"),
    responsibilitiesList: document.getElementById("jdResponsibilitiesList"),
    expSummary: document.getElementById("jdExpSummary"),
    expDetailsList: document.getElementById("jdExpDetailsList"),
    appReqList: document.getElementById("jdAppReqList"),
    termsList: document.getElementById("jdTermsList"),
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

  function validateResumeFile(file) {
    if (!file) return null;
    const lower = file.name.toLowerCase();
    if (!ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext))) {
      return "Unsupported resume format. Please upload a PDF (.pdf) or DOCX (.docx) file.";
    }
    if (file.type && !ALLOWED_MIMES.includes(file.type.toLowerCase())) {
      return "Unsupported resume MIME type. Allowed formats: PDF, DOCX.";
    }
    if (file.size <= 0) return "The selected resume file is empty.";
    if (file.size > MAX_RESUME_BYTES) return "Selected resume exceeds the 5 MB limit.";
    return null;
  }

  function setSelectedResume(file) {
    if (!file) {
      jdState.selectedFile = null;
      els.resumeInput.value = "";
      els.selectedResumeBox.classList.add("hidden");
      els.selectedResumeName.textContent = "";
      els.selectedResumeMeta.textContent = "";
      return;
    }

    const err = validateResumeFile(file);
    if (err) {
      setSelectedResume(null);
      showBanner(err, "error");
      return;
    }

    hideBanner();
    jdState.selectedFile = file;
    els.selectedResumeName.textContent = file.name;
    els.selectedResumeMeta.textContent = `${formatBytes(file.size)} · Extracted & redacted in memory for JD comparison`;
    els.selectedResumeBox.classList.remove("hidden");
  }

  function renderChipList(container, items, className, emptyText) {
    container.innerHTML = "";
    const list = Array.isArray(items) && items.length ? items : null;
    if (!list) {
      const note = document.createElement("p");
      note.className = "ra-muted-note";
      note.textContent = emptyText;
      container.appendChild(note);
      return;
    }
    list.forEach((item) => {
      const chip = document.createElement("span");
      chip.className = className;
      chip.textContent = item;
      container.appendChild(chip);
    });
  }

  function renderBulletList(container, items, emptyText) {
    container.innerHTML = "";
    const list = Array.isArray(items) && items.length ? items : [emptyText];
    list.forEach((text) => {
      const li = document.createElement("li");
      li.textContent = text;
      container.appendChild(li);
    });
  }

  function renderSavedSelect() {
    els.savedSelect.innerHTML = "";
    const blank = document.createElement("option");
    blank.value = "";
    blank.textContent = jdState.savedList.length
      ? "New Job Description Analysis"
      : "No saved JD analyses yet";
    els.savedSelect.appendChild(blank);

    jdState.savedList.forEach((item) => {
      const opt = document.createElement("option");
      opt.value = String(item.id);
      const suffix = item.resumeCompared ? " (with Resume Match)" : "";
      opt.textContent = `${item.jobTitle}${suffix}`;
      els.savedSelect.appendChild(opt);
    });

    els.savedSelect.value = jdState.activeId ? String(jdState.activeId) : "";
    els.deleteBtn.classList.toggle("hidden", !jdState.activeId);
  }

  function renderAnalysisReport(record) {
    const a = (record && record.analysis) || {};
    els.emptyState.classList.add("hidden");
    els.reportRoot.classList.remove("hidden");

    els.resultTitle.textContent = a.jobTitle || "Job Description Overview";
    const exp = a.experienceRequirements || {};
    els.expLevelBadge.textContent = exp.level || "Level Not Specified";
    els.companyInfo.textContent = a.companyInfo || "Not specified in the job description.";

    const comp = a.resumeComparison || {};
    els.metaLine.textContent = comp.compared
      ? `Analyzed ${record.createdAt || "just now"} · Compared with resume: ${comp.resumeFilename || record.resumeFilename || "uploaded file"}`
      : `Analyzed ${record.createdAt || "just now"} · Upload a resume to enable side-by-side skill comparison`;

    els.matchSummary.textContent =
      comp.matchSummary ||
      "Upload a PDF or DOCX resume to compare your demonstrated skills against this role.";

    if (comp.compared) {
      els.comparisonGrid.classList.remove("hidden");
      renderChipList(
        els.demonstratedList,
        comp.demonstratedSkills,
        "jd-chip is-match",
        "No directly matching skills detected from the resume text.",
      );
      renderChipList(
        els.developList,
        comp.skillsToDevelop,
        "jd-chip is-gap",
        "No obvious missing skills detected against the pasted requirements.",
      );
    } else {
      els.comparisonGrid.classList.add("hidden");
    }

    // Learning areas
    els.learningList.innerHTML = "";
    const learningAreas = Array.isArray(comp.learningAreas) ? comp.learningAreas : [];
    if (!learningAreas.length) {
      const p = document.createElement("p");
      p.className = "ra-muted-note";
      p.textContent = "No specific learning gaps flagged.";
      els.learningList.appendChild(p);
    } else {
      learningAreas.forEach((area) => {
        const card = document.createElement("div");
        card.className = "ra-rewrite-card";

        const title = document.createElement("div");
        title.className = "ra-rewrite-title";
        title.textContent = area.topic || "Recommended Learning Area";

        const why = document.createElement("p");
        why.className = "ra-rewrite-exp";
        why.textContent = area.whyItMatters ? `Why it matters: ${area.whyItMatters}` : "";

        const action = document.createElement("p");
        action.className = "ra-rewrite-sug";
        action.textContent = area.practicalAction ? `Suggested focus: ${area.practicalAction}` : "";

        card.appendChild(title);
        if (why.textContent) card.appendChild(why);
        if (action.textContent) card.appendChild(action);
        els.learningList.appendChild(card);
      });
    }

    // Priority skills
    els.prioritySkillsList.innerHTML = "";
    const priorities = Array.isArray(a.prioritySkills) ? a.prioritySkills : [];
    if (!priorities.length) {
      const p = document.createElement("p");
      p.className = "ra-muted-note";
      p.textContent = "No priority skill breakdown returned.";
      els.prioritySkillsList.appendChild(p);
    } else {
      priorities.forEach((ps) => {
        const row = document.createElement("div");
        row.className = "jd-priority-row";

        const left = document.createElement("div");
        const name = document.createElement("strong");
        name.textContent = ps.skill || "";
        const cat = document.createElement("span");
        cat.className = "jd-priority-cat";
        cat.textContent = ` · ${ps.category || "Skill"}`;
        left.appendChild(name);
        left.appendChild(cat);

        const badge = document.createElement("span");
        const imp = ps.importance || "Core Requirement";
        const tone =
          imp === "Core Requirement"
            ? "prio-high"
            : imp === "Strongly Preferred"
              ? "prio-medium"
              : "prio-low";
        badge.className = `ra-priority-badge ${tone}`;
        badge.textContent = imp;

        row.appendChild(left);
        row.appendChild(badge);
        els.prioritySkillsList.appendChild(row);
      });
    }

    renderChipList(
      els.techSkillsList,
      a.technicalSkills,
      "ra-skill-tag",
      "No explicit technical skills listed.",
    );
    renderChipList(
      els.softSkillsList,
      a.softSkills,
      "jd-chip is-neutral",
      "No explicit soft skills listed.",
    );
    renderChipList(
      els.keywordsList,
      a.importantKeywords,
      "jd-chip is-keyword",
      "No distinct keywords extracted.",
    );

    renderBulletList(
      els.qualificationsList,
      a.requiredQualifications,
      "No specific qualifications listed.",
    );
    renderBulletList(
      els.responsibilitiesList,
      a.responsibilities,
      "No specific responsibilities listed.",
    );

    els.expSummary.textContent =
      exp.summary || "Experience requirements were not explicitly detailed.";
    renderBulletList(
      els.expDetailsList,
      exp.details,
      "Check the posting for years of experience or internship eligibility.",
    );
    renderBulletList(
      els.appReqList,
      a.applicationRequirements,
      "No special extra application documents were mentioned.",
    );

    // Difficult terms glossary
    els.termsList.innerHTML = "";
    const terms = Array.isArray(a.difficultTerms) ? a.difficultTerms : [];
    if (!terms.length) {
      const p = document.createElement("p");
      p.className = "ra-muted-note";
      p.textContent = "No specialized acronyms or difficult jargon detected in this description.";
      els.termsList.appendChild(p);
    } else {
      terms.forEach((t) => {
        const card = document.createElement("div");
        card.className = "ra-rewrite-card";

        const termEl = document.createElement("div");
        termEl.className = "ra-rewrite-title";
        termEl.textContent = t.term || "";

        const expEl = document.createElement("p");
        expEl.className = "ra-rewrite-exp";
        expEl.textContent = t.explanation || "";

        card.appendChild(termEl);
        card.appendChild(expEl);
        els.termsList.appendChild(card);
      });
    }
  }

  function resetView() {
    hideBanner();
    jdState.activeId = null;
    els.inputText.value = "";
    setSelectedResume(null);
    els.reportRoot.classList.add("hidden");
    els.emptyState.classList.remove("hidden");
    renderSavedSelect();
  }

  async function fetchSavedAnalyses() {
    try {
      const res = await fetch("/api/jd/analyses");
      if (!res.ok) return;
      const data = await res.json().catch(() => ({}));
      jdState.savedList = Array.isArray(data.analyses) ? data.analyses : [];
      renderSavedSelect();
    } catch {
      // Ignore transient errors
    }
  }

  async function loadAnalysis(id) {
    hideBanner();
    try {
      const res = await fetch(`/api/jd/analyses/${id}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.jdAnalysis) {
        throw new Error(data.error || "Unable to load saved job description analysis.");
      }
      jdState.activeId = data.jdAnalysis.id;
      renderSavedSelect();
      renderAnalysisReport(data.jdAnalysis);
    } catch (err) {
      showBanner(err.message || "Failed to load analysis.", "error");
    }
  }

  async function handleAnalyze() {
    if (jdState.isAnalyzing) return;
    hideBanner();
    const jdText = els.inputText.value.trim();
    if (jdText.length < 25) {
      showBanner("Please paste a job description (at least 25 characters) before analyzing.", "error");
      els.inputText.focus();
      return;
    }

    jdState.isAnalyzing = true;
    els.analyzeBtn.disabled = true;
    els.loadingBox.classList.remove("hidden");

    try {
      let res;
      if (jdState.selectedFile) {
        const formData = new FormData();
        formData.append("jobDescription", jdText);
        formData.append("resume", jdState.selectedFile);
        res = await fetch("/api/jd/analyze", {
          method: "POST",
          body: formData,
        });
      } else {
        res = await fetch("/api/jd/analyze", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ jobDescription: jdText }),
        });
      }

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.jdAnalysis) {
        throw new Error(data.error || `Analysis failed (HTTP ${res.status}).`);
      }

      jdState.activeId = data.jdAnalysis.id;
      await fetchSavedAnalyses();
      renderAnalysisReport(data.jdAnalysis);
      showBanner(
        jdState.selectedFile
          ? "Job description analyzed and compared against your redacted resume."
          : "Job description analyzed successfully.",
        "success",
      );
    } catch (err) {
      showBanner(err.message || "Unable to analyze job description.", "error");
    } finally {
      jdState.isAnalyzing = false;
      els.analyzeBtn.disabled = false;
      els.loadingBox.classList.add("hidden");
    }
  }

  async function handleDeleteConfirmed() {
    if (!jdState.activeId) return;
    hideBanner();
    try {
      const res = await fetch(`/api/jd/analyses/${jdState.activeId}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || "Unable to delete job description analysis.");
      }
      resetView();
      await fetchSavedAnalyses();
      showBanner("Saved job description analysis deleted.", "success");
    } catch (err) {
      showBanner(err.message || "Failed to delete analysis.", "error");
    }
  }

  function bindEvents() {
    els.bannerDismissBtn.addEventListener("click", hideBanner);
    els.newBtn.addEventListener("click", resetView);
    els.analyzeBtn.addEventListener("click", handleAnalyze);

    els.browseResumeBtn.addEventListener("click", () => {
      els.resumeInput.click();
    });
    els.resumeInput.addEventListener("change", () => {
      const f = els.resumeInput.files && els.resumeInput.files[0];
      if (f) setSelectedResume(f);
    });
    els.clearResumeBtn.addEventListener("click", () => setSelectedResume(null));

    els.savedSelect.addEventListener("change", () => {
      const val = els.savedSelect.value;
      if (!val) {
        resetView();
        return;
      }
      loadAnalysis(Number(val));
    });

    els.deleteBtn.addEventListener("click", () => {
      if (!jdState.activeId) return;
      if (typeof jdState.confirmOpener === "function") {
        jdState.confirmOpener(
          "Delete Analysis",
          "Remove this saved job description analysis from history?",
          "Delete",
          handleDeleteConfirmed,
        );
      } else {
        handleDeleteConfirmed();
      }
    });
  }

  window.JobNovaJdAnalyzer = {
    init(openConfirmFn) {
      jdState.confirmOpener = openConfirmFn;
      bindEvents();
      window.addEventListener("jobnova:auth-changed", (event) => {
        if (event.detail && event.detail.authenticated) {
          fetchSavedAnalyses();
        } else {
          resetView();
          jdState.savedList = [];
          els.savedSelect.innerHTML = '<option value="">No saved JD analyses yet</option>';
        }
      });
      if (window.JobNovaAuth && window.JobNovaAuth.isAuthenticated()) {
        fetchSavedAnalyses();
      }
    },
    onOpen() {
      fetchSavedAnalyses();
    },
  };
})();
