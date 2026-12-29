(() => {
  "use strict";

  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  const clState = {
    activeId: null,
    savedList: [],
    isGenerating: false,
    isSaving: false,
    isExporting: false,
    requirementHighlights: [],
    confirmOpener: null,
    copyTimer: null,
  };

  const els = {
    savedSelect: document.getElementById("clSavedSelect"),
    newBtn: document.getElementById("clNewBtn"),
    saveBtn: document.getElementById("clSaveBtn"),
    deleteBtn: document.getElementById("clDeleteBtn"),
    generateBtn: document.getElementById("clGenerateBtn"),
    copyBtn: document.getElementById("clCopyBtn"),
    downloadPdfBtn: document.getElementById("clDownloadPdfBtn"),
    statusBanner: document.getElementById("clStatusBanner"),
    statusText: document.getElementById("clStatusText"),
    bannerDismissBtn: document.getElementById("clBannerDismissBtn"),
    loadingBox: document.getElementById("clLoadingBox"),
    applicantName: document.getElementById("clApplicantName"),
    applicantEmail: document.getElementById("clApplicantEmail"),
    applicantPhone: document.getElementById("clApplicantPhone"),
    applicantLocation: document.getElementById("clApplicantLocation"),
    recipientName: document.getElementById("clRecipientName"),
    jobPosition: document.getElementById("clJobPosition"),
    companyName: document.getElementById("clCompanyName"),
    tone: document.getElementById("clTone"),
    title: document.getElementById("clTitle"),
    jobDescription: document.getElementById("clJobDescription"),
    education: document.getElementById("clEducation"),
    skills: document.getElementById("clSkills"),
    projects: document.getElementById("clProjects"),
    experience: document.getElementById("clExperience"),
    highlightsBox: document.getElementById("clHighlightsBox"),
    highlightsList: document.getElementById("clHighlightsList"),
    letterEditor: document.getElementById("clLetterEditor"),
    wordCountLabel: document.getElementById("clWordCountLabel"),
    previewSheet: document.getElementById("clPreviewSheet"),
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

  function collectPayload() {
    return {
      title: els.title.value.trim(),
      applicantName: els.applicantName.value.trim(),
      applicantEmail: els.applicantEmail.value.trim(),
      applicantPhone: els.applicantPhone.value.trim(),
      applicantLocation: els.applicantLocation.value.trim(),
      recipientName: els.recipientName.value.trim() || "Hiring Manager",
      jobPosition: els.jobPosition.value.trim(),
      companyName: els.companyName.value.trim(),
      tone: els.tone.value || "formal",
      jobDescription: els.jobDescription.value.trim(),
      education: els.education.value.trim(),
      skills: els.skills.value.trim(),
      projects: els.projects.value.trim(),
      experience: els.experience.value.trim(),
      letterText: els.letterEditor.value.trim(),
      requirementHighlights: clState.requirementHighlights.slice(),
    };
  }

  function validateInputs(payload, requireLetterText = false) {
    if (!payload.applicantName) return "Applicant name is required.";
    if (!payload.jobPosition) return "Job position is required.";
    if (!payload.companyName) return "Company name is required.";
    if (!payload.jobDescription || payload.jobDescription.length < 15) {
      return "Please provide the job description (at least 15 characters) so the cover letter can be tailored accurately.";
    }
    if (payload.applicantEmail && !EMAIL_RE.test(payload.applicantEmail)) {
      return "Please enter a valid applicant email address.";
    }
    if (requireLetterText && !payload.letterText) {
      return "Please generate or enter cover letter content first.";
    }
    return null;
  }

  function setControlsBusy(busy) {
    els.generateBtn.disabled = busy;
    els.saveBtn.disabled = busy;
    els.downloadPdfBtn.disabled = busy;
    els.loadingBox.classList.toggle("hidden", !clState.isGenerating);
  }

  function renderHighlights() {
    els.highlightsList.innerHTML = "";
    if (!clState.requirementHighlights.length) {
      els.highlightsBox.classList.add("hidden");
      return;
    }
    clState.highlightsBox.classList.remove("hidden");
    clState.requirementHighlights.forEach((item) => {
      const chip = document.createElement("span");
      chip.className = "cl-highlight-chip";
      chip.textContent = item;
      els.highlightsList.appendChild(chip);
    });
  }

  function updateWordCountAndButtons() {
    const raw = els.letterEditor.value.trim();
    const words = raw ? raw.split(/\s+/).filter(Boolean).length : 0;
    els.wordCountLabel.textContent = `${words} word${words === 1 ? "" : "s"}`;
    const hasLetter = words > 0;
    els.copyBtn.disabled = !hasLetter;
    els.downloadPdfBtn.disabled = !hasLetter || clState.isGenerating || clState.isExporting;
  }

  function renderLivePreview() {
    const data = collectPayload();
    const sheet = els.previewSheet;
    sheet.innerHTML = "";

    const header = document.createElement("div");
    header.className = "cl-paper-header";

    const nameEl = document.createElement("h2");
    nameEl.className = "cl-paper-name";
    nameEl.textContent = data.applicantName || "Your Full Name";
    header.appendChild(nameEl);

    const contactParts = [
      data.applicantEmail,
      data.applicantPhone,
      data.applicantLocation,
    ].filter(Boolean);
    if (contactParts.length) {
      const contactEl = document.createElement("p");
      contactEl.className = "cl-paper-contact";
      contactEl.textContent = contactParts.join("  |  ");
      header.appendChild(contactEl);
    }
    sheet.appendChild(header);

    const rawLetter = els.letterEditor.value.replace(/\r\n/g, "\n").trim();
    if (!rawLetter) {
      const emptyWrap = document.createElement("div");
      emptyWrap.className = "cl-paper-empty";

      const p1 = document.createElement("p");
      p1.className = "cl-paper-subject";
      p1.textContent =
        data.jobPosition && data.companyName
          ? `Re: Application for ${data.jobPosition} at ${data.companyName}`
          : "Re: Job Application Cover Letter Preview";

      const p2 = document.createElement("p");
      p2.className = "cl-paper-placeholder";
      p2.textContent =
        "Fill in your details and target job description on the left, then click Generate Cover Letter. Your tailored letter will appear here and can be freely edited before copying or downloading as PDF.";

      emptyWrap.appendChild(p1);
      emptyWrap.appendChild(p2);
      sheet.appendChild(emptyWrap);
      updateWordCountAndButtons();
      return;
    }

    const blocks = rawLetter.split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
    // Skip duplicate top applicant contact block if the generated letter starts with applicantName
    const bodyBlocks = blocks.slice();
    if (bodyBlocks.length > 1) {
      const firstLines = bodyBlocks[0].split("\n").map((l) => l.trim()).filter(Boolean);
      if (
        data.applicantName &&
        firstLines[0] &&
        firstLines[0].toLowerCase() === data.applicantName.toLowerCase()
      ) {
        bodyBlocks.shift();
      }
    }

    bodyBlocks.forEach((block) => {
      const p = document.createElement("p");
      const trimmed = block.trim();
      if (trimmed.toLowerCase().startsWith("re:")) {
        p.className = "cl-paper-subject";
      } else {
        p.className = "cl-paper-para";
      }

      const lines = block.split("\n");
      lines.forEach((line, idx) => {
        if (idx > 0) p.appendChild(document.createElement("br"));
        p.appendChild(document.createTextNode(line));
      });
      sheet.appendChild(p);
    });

    updateWordCountAndButtons();
  }

  function applyFormData(record) {
    const data = (record && record.data) || record || {};
    clState.activeId = record && record.id ? record.id : null;
    els.applicantName.value = data.applicantName || "";
    els.applicantEmail.value = data.applicantEmail || "";
    els.applicantPhone.value = data.applicantPhone || "";
    els.applicantLocation.value = data.applicantLocation || "";
    els.recipientName.value = data.recipientName || "Hiring Manager";
    els.jobPosition.value = data.jobPosition || "";
    els.companyName.value = data.companyName || "";
    els.tone.value = data.tone || "formal";
    els.title.value = (record && record.title) || data.title || "";
    els.jobDescription.value = data.jobDescription || "";
    els.education.value = data.education || "";
    els.skills.value = data.skills || "";
    els.projects.value = data.projects || "";
    els.experience.value = data.experience || "";
    els.letterEditor.value = (record && record.letterText) || data.letterText || "";
    clState.requirementHighlights = Array.isArray(
      record && record.requirementHighlights,
    )
      ? record.requirementHighlights.slice()
      : [];

    els.deleteBtn.classList.toggle("hidden", !clState.activeId);
    renderSavedDropdown();
    renderHighlights();
    renderLivePreview();
  }

  function resetDraft() {
    hideBanner();
    applyFormData({
      id: null,
      title: "",
      letterText: "",
      requirementHighlights: [],
      data: {
        recipientName: "Hiring Manager",
        tone: "formal",
      },
    });
  }

  function renderSavedDropdown() {
    const select = els.savedSelect;
    select.innerHTML = "";
    const draftOpt = document.createElement("option");
    draftOpt.value = "";
    draftOpt.textContent = "Unsaved Draft";
    select.appendChild(draftOpt);

    clState.savedList.forEach((item) => {
      const opt = document.createElement("option");
      opt.value = String(item.id);
      opt.textContent = `${item.title} (${item.company_name || item.companyName || ""})`;
      select.appendChild(opt);
    });

    select.value = clState.activeId ? String(clState.activeId) : "";
    els.deleteBtn.classList.toggle("hidden", !clState.activeId);
  }

  async function fetchSavedCoverLetters() {
    try {
      const res = await fetch("/api/cover-letters");
      if (!res.ok) return;
      const data = await res.json().catch(() => ({}));
      clState.savedList = Array.isArray(data.coverLetters) ? data.coverLetters : [];
      renderSavedDropdown();
    } catch {
      // Non-fatal in standalone preview if endpoint differs
    }
  }

  async function loadCoverLetter(letterId) {
    hideBanner();
    try {
      const res = await fetch(`/api/cover-letters/${letterId}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.coverLetter) {
        throw new Error(data.error || "Unable to load saved cover letter.");
      }
      applyFormData(data.coverLetter);
      showBanner(`Loaded "${data.coverLetter.title}".`, "success");
    } catch (err) {
      showBanner(err.message || "Failed to load saved cover letter.", "error");
    }
  }

  async function handleGenerate() {
    if (clState.isGenerating) return;
    hideBanner();
    const payload = collectPayload();
    const errMsg = validateInputs(payload, false);
    if (errMsg) {
      showBanner(errMsg, "error");
      return;
    }

    clState.isGenerating = true;
    setControlsBusy(true);
    try {
      const res = await fetch("/api/cover-letters/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.generated) {
        throw new Error(data.error || `Generation failed (HTTP ${res.status}).`);
      }

      const gen = data.generated;
      clState.requirementHighlights = Array.isArray(gen.requirementHighlights)
        ? gen.requirementHighlights
        : [];
      els.letterEditor.value = gen.letterText || "";
      if (!els.title.value.trim()) {
        els.title.value = `${payload.jobPosition} — ${payload.companyName}`;
      }
      renderHighlights();
      renderLivePreview();
      showBanner(
        "Cover letter generated strictly from your background and job description. Edit freely before copying or exporting.",
        "success",
      );
    } catch (err) {
      showBanner(err.message || "Failed to generate cover letter.", "error");
    } finally {
      clState.isGenerating = false;
      setControlsBusy(false);
    }
  }

  async function handleSave() {
    if (clState.isSaving) return;
    hideBanner();
    const payload = collectPayload();
    const errMsg = validateInputs(payload, false);
    if (errMsg) {
      showBanner(errMsg, "error");
      return;
    }

    clState.isSaving = true;
    setControlsBusy(true);
    try {
      const isUpdate = Boolean(clState.activeId);
      const url = isUpdate
        ? `/api/cover-letters/${clState.activeId}`
        : "/api/cover-letters";
      const res = await fetch(url, {
        method: isUpdate ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.coverLetter) {
        throw new Error(data.error || "Unable to save cover letter.");
      }

      clState.activeId = data.coverLetter.id;
      await fetchSavedCoverLetters();
      els.deleteBtn.classList.remove("hidden");
      showBanner(
        isUpdate ? "Cover letter updated in database." : "Cover letter saved to database.",
        "success",
      );
    } catch (err) {
      showBanner(err.message || "Failed to save cover letter.", "error");
    } finally {
      clState.isSaving = false;
      setControlsBusy(false);
    }
  }

  async function handleDeleteConfirmed() {
    if (!clState.activeId) return;
    hideBanner();
    try {
      const res = await fetch(`/api/cover-letters/${clState.activeId}`, {
        method: "DELETE",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Unable to delete cover letter.");
      }
      resetDraft();
      await fetchSavedCoverLetters();
      showBanner("Saved cover letter deleted.", "success");
    } catch (err) {
      showBanner(err.message || "Failed to delete cover letter.", "error");
    }
  }

  async function handleCopy() {
    const text = els.letterEditor.value.trim();
    if (!text) return;

    let copied = false;
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      try {
        await navigator.clipboard.writeText(text);
        copied = true;
      } catch {
        copied = false;
      }
    }

    if (!copied) {
      const temp = document.createElement("textarea");
      temp.value = text;
      temp.setAttribute("readonly", "");
      temp.style.position = "fixed";
      temp.style.left = "-9999px";
      document.body.appendChild(temp);
      temp.select();
      try {
        copied = document.execCommand("copy");
      } catch {
        copied = false;
      }
      document.body.removeChild(temp);
    }

    if (copied) {
      els.copyBtn.textContent = "Copied!";
      if (clState.copyTimer) clearTimeout(clState.copyTimer);
      clState.copyTimer = setTimeout(() => {
        els.copyBtn.textContent = "Copy Content";
      }, 2200);
      showBanner("Cover letter copied to clipboard.", "success");
    } else {
      showBanner("Unable to access clipboard automatically. Please select and copy from the editor.", "error");
    }
  }

  async function handleDownloadPdf() {
    if (clState.isExporting) return;
    hideBanner();
    const payload = collectPayload();
    const errMsg = validateInputs(payload, true);
    if (errMsg) {
      showBanner(errMsg, "error");
      return;
    }

    clState.isExporting = true;
    setControlsBusy(true);
    try {
      const res = await fetch("/api/cover-letters/pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || `PDF export failed (HTTP ${res.status}).`);
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const safeName = `${payload.applicantName}_${payload.companyName}`
        .replace(/[^A-Za-z0-9_-]+/g, "_")
        .replace(/^_+|_+$/g, "");
      const link = document.createElement("a");
      link.href = url;
      link.download = `${safeName || "JobNova"}_Cover_Letter.pdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showBanner("Cover letter PDF downloaded.", "success");
    } catch (err) {
      showBanner(err.message || "Failed to generate cover letter PDF.", "error");
    } finally {
      clState.isExporting = false;
      setControlsBusy(false);
    }
  }

  function bindEvents() {
    els.bannerDismissBtn.addEventListener("click", hideBanner);
    els.newBtn.addEventListener("click", resetDraft);
    els.saveBtn.addEventListener("click", handleSave);
    els.generateBtn.addEventListener("click", handleGenerate);
    els.copyBtn.addEventListener("click", handleCopy);
    els.downloadPdfBtn.addEventListener("click", handleDownloadPdf);

    els.deleteBtn.addEventListener("click", () => {
      if (!clState.activeId) return;
      const title = els.title.value.trim() || "this cover letter";
      if (typeof clState.confirmOpener === "function") {
        clState.confirmOpener(
          "Delete Cover Letter",
          `Permanently remove "${title}" from your saved cover letters?`,
          "Delete",
          handleDeleteConfirmed,
        );
      } else {
        handleDeleteConfirmed();
      }
    });

    els.savedSelect.addEventListener("change", () => {
      const val = els.savedSelect.value;
      if (!val) {
        resetDraft();
        return;
      }
      loadCoverLetter(Number(val));
    });

    [
      els.applicantName,
      els.applicantEmail,
      els.applicantPhone,
      els.applicantLocation,
      els.recipientName,
      els.jobPosition,
      els.companyName,
      els.letterEditor,
    ].forEach((input) => {
      input.addEventListener("input", renderLivePreview);
    });
  }

  window.JobNovaCoverLetter = {
    init(openConfirmFn) {
      clState.confirmOpener = openConfirmFn;
      bindEvents();
      renderHighlights();
      renderLivePreview();
      window.addEventListener("jobnova:auth-changed", (event) => {
        if (event.detail && event.detail.authenticated) {
          fetchSavedCoverLetters();
        } else {
          resetDraft();
          clState.savedList = [];
          els.savedSelect.innerHTML = '<option value="">No saved cover letters yet</option>';
        }
      });
      if (window.JobNovaAuth && window.JobNovaAuth.isAuthenticated()) {
        fetchSavedCoverLetters();
      }
    },
    onOpen() {
      fetchSavedCoverLetters();
      renderLivePreview();
    },
  };
})();
