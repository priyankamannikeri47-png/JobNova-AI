(() => {
  "use strict";

  const ipState = {
    activeSession: null,
    savedList: [],
    currentIndex: 0,
    activeMode: "mock", // "mock" | "bank"
    showSampleAnswer: false,
    isGenerating: false,
    isSubmitting: false,
    confirmOpener: null,
  };

  const els = {
    savedSelect: document.getElementById("ipSavedSelect"),
    newBtn: document.getElementById("ipNewBtn"),
    deleteBtn: document.getElementById("ipDeleteBtn"),
    statusBanner: document.getElementById("ipStatusBanner"),
    statusText: document.getElementById("ipStatusText"),
    bannerDismissBtn: document.getElementById("ipBannerDismissBtn"),
    categorySelect: document.getElementById("ipCategorySelect"),
    levelSelect: document.getElementById("ipLevelSelect"),
    targetRoleInput: document.getElementById("ipTargetRoleInput"),
    countSelect: document.getElementById("ipCountSelect"),
    generateBtn: document.getElementById("ipGenerateBtn"),
    loadingBox: document.getElementById("ipLoadingBox"),
    emptyState: document.getElementById("ipEmptyState"),
    workspaceRoot: document.getElementById("ipWorkspaceRoot"),
    disclaimerText: document.getElementById("ipDisclaimerText"),
    sessionTitle: document.getElementById("ipSessionTitle"),
    sessionMeta: document.getElementById("ipSessionMeta"),
    modeMockBtn: document.getElementById("ipModeMockBtn"),
    modeBankBtn: document.getElementById("ipModeBankBtn"),
    mockPanel: document.getElementById("ipMockPanel"),
    bankPanel: document.getElementById("ipBankPanel"),
    progressDots: document.getElementById("ipProgressDots"),
    questionCounter: document.getElementById("ipQuestionCounter"),
    questionTypeBadge: document.getElementById("ipQuestionTypeBadge"),
    difficultyBadge: document.getElementById("ipDifficultyBadge"),
    currentQuestionText: document.getElementById("ipCurrentQuestionText"),
    toggleSampleBtn: document.getElementById("ipToggleSampleBtn"),
    sampleBox: document.getElementById("ipSampleBox"),
    keyPointsList: document.getElementById("ipKeyPointsList"),
    sampleAnswerText: document.getElementById("ipSampleAnswerText"),
    answerInput: document.getElementById("ipAnswerInput"),
    submitAnswerBtn: document.getElementById("ipSubmitAnswerBtn"),
    prevQuestionBtn: document.getElementById("ipPrevQuestionBtn"),
    nextQuestionBtn: document.getElementById("ipNextQuestionBtn"),
    evaluatingBox: document.getElementById("ipEvaluatingBox"),
    feedbackCard: document.getElementById("ipFeedbackCard"),
    readinessBadge: document.getElementById("ipReadinessBadge"),
    overallAssessment: document.getElementById("ipOverallAssessment"),
    strengthsList: document.getElementById("ipStrengthsList"),
    gapsList: document.getElementById("ipGapsList"),
    suggestionsList: document.getElementById("ipSuggestionsList"),
    improvedAnswerText: document.getElementById("ipImprovedAnswerText"),
    prepTipsList: document.getElementById("ipPrepTipsList"),
    questionBankList: document.getElementById("ipQuestionBankList"),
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

  function renderSavedDropdown() {
    els.savedSelect.innerHTML = "";
    const blank = document.createElement("option");
    blank.value = "";
    blank.textContent = ipState.savedList.length
      ? "Start New Interview Session"
      : "No saved sessions yet";
    els.savedSelect.appendChild(blank);

    ipState.savedList.forEach((item) => {
      const opt = document.createElement("option");
      opt.value = String(item.id);
      opt.textContent = `${item.title} (${item.attemptCount || 0} answered)`;
      els.savedSelect.appendChild(opt);
    });

    const activeId = ipState.activeSession ? ipState.activeSession.id : null;
    els.savedSelect.value = activeId ? String(activeId) : "";
    els.deleteBtn.classList.toggle("hidden", !activeId);
  }

  function latestAttemptForQuestion(qIndex) {
    const sess = ipState.activeSession;
    if (!sess || !Array.isArray(sess.attempts)) return null;
    for (let i = sess.attempts.length - 1; i >= 0; i -= 1) {
      if (Number(sess.attempts[i].questionIndex) === qIndex) {
        return sess.attempts[i];
      }
    }
    return null;
  }

  function switchMode(mode) {
    ipState.activeMode = mode === "bank" ? "bank" : "mock";
    els.modeMockBtn.classList.toggle("active", ipState.activeMode === "mock");
    els.modeBankBtn.classList.toggle("active", ipState.activeMode === "bank");
    els.mockPanel.classList.toggle("hidden", ipState.activeMode !== "mock");
    els.bankPanel.classList.toggle("hidden", ipState.activeMode !== "bank");
  }

  function renderBullets(container, items) {
    container.innerHTML = "";
    (Array.isArray(items) ? items : []).forEach((text) => {
      const li = document.createElement("li");
      li.textContent = text;
      container.appendChild(li);
    });
  }

  function renderCurrentMockQuestion() {
    const sess = ipState.activeSession;
    if (!sess || !Array.isArray(sess.questions) || !sess.questions.length) return;

    const total = sess.questions.length;
    if (ipState.currentIndex >= total) ipState.currentIndex = total - 1;
    if (ipState.currentIndex < 0) ipState.currentIndex = 0;

    const q = sess.questions[ipState.currentIndex];
    els.questionCounter.textContent = `Question ${ipState.currentIndex + 1} of ${total}`;
    els.questionTypeBadge.textContent = q.questionType || sess.categoryLabel;
    els.difficultyBadge.textContent = q.difficulty || "Foundational";
    els.currentQuestionText.textContent = q.question;

    renderBullets(els.keyPointsList, q.keyPoints);
    els.sampleAnswerText.textContent = q.sampleAnswer || "";
    els.sampleBox.classList.toggle("hidden", !ipState.showSampleAnswer);
    els.toggleSampleBtn.textContent = ipState.showSampleAnswer
      ? "Hide Sample Answer"
      : "Reveal Sample Answer";

    els.prevQuestionBtn.disabled = ipState.currentIndex === 0;
    els.nextQuestionBtn.disabled = ipState.currentIndex >= total - 1;

    // Render clickable progress pills
    els.progressDots.innerHTML = "";
    sess.questions.forEach((_, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "ip-q-step";
      if (idx === ipState.currentIndex) btn.classList.add("is-current");
      if (latestAttemptForQuestion(idx)) btn.classList.add("is-answered");
      btn.textContent = `Q${idx + 1}`;
      btn.addEventListener("click", () => {
        ipState.currentIndex = idx;
        ipState.showSampleAnswer = false;
        renderCurrentMockQuestion();
      });
      els.progressDots.appendChild(btn);
    });

    const attempt = latestAttemptForQuestion(ipState.currentIndex);
    if (attempt) {
      els.answerInput.value = attempt.userAnswer || "";
      renderFeedbackCard(attempt.feedback);
    } else {
      els.answerInput.value = "";
      els.feedbackCard.classList.add("hidden");
    }
  }

  function renderFeedbackCard(fb) {
    if (!fb) {
      els.feedbackCard.classList.add("hidden");
      return;
    }
    els.feedbackCard.classList.remove("hidden");
    const signal = fb.readinessSignal || "Good Start";
    els.readinessBadge.textContent = signal;
    const toneClass =
      signal === "Strong & Clear" || signal === "Solid Answer"
        ? "tone-good"
        : signal === "Good Start"
          ? "tone-warn"
          : "tone-bad";
    els.readinessBadge.className = `ra-readiness-pill ${toneClass}`;

    els.overallAssessment.textContent = fb.overallAssessment || "";
    renderBullets(els.strengthsList, fb.strengths);
    renderBullets(els.gapsList, fb.gapsOrMissedPoints);
    renderBullets(els.suggestionsList, fb.improvementSuggestions);
    els.improvedAnswerText.textContent = fb.improvedSampleAnswer || "";
  }

  function renderQuestionBank() {
    const sess = ipState.activeSession;
    if (!sess) return;

    renderBullets(els.prepTipsList, sess.prepTips);
    els.questionBankList.innerHTML = "";

    (sess.questions || []).forEach((q, idx) => {
      const card = document.createElement("article");
      card.className = "rb-card ip-bank-card";

      const head = document.createElement("div");
      head.className = "rb-card-head";

      const titleWrap = document.createElement("div");
      const numLabel = document.createElement("span");
      numLabel.className = "ip-q-label";
      numLabel.textContent = `Question ${idx + 1} · ${q.questionType || sess.categoryLabel}`;
      const qHeading = document.createElement("h3");
      qHeading.className = "ip-bank-q-title";
      qHeading.textContent = q.question;
      titleWrap.appendChild(numLabel);
      titleWrap.appendChild(qHeading);

      const badge = document.createElement("span");
      badge.className = "ra-status-badge tone-neutral";
      badge.textContent = q.difficulty || "Foundational";

      head.appendChild(titleWrap);
      head.appendChild(badge);
      card.appendChild(head);

      if (Array.isArray(q.keyPoints) && q.keyPoints.length) {
        const kpTitle = document.createElement("h4");
        kpTitle.className = "ra-sublabel";
        kpTitle.textContent = "Key Points to Cover";
        const ul = document.createElement("ul");
        ul.className = "ra-bullet-list";
        q.keyPoints.forEach((kp) => {
          const li = document.createElement("li");
          li.textContent = kp;
          ul.appendChild(li);
        });
        card.appendChild(kpTitle);
        card.appendChild(ul);
      }

      const sampleWrap = document.createElement("div");
      sampleWrap.className = "ip-sample-inline";
      const sTitle = document.createElement("h4");
      sTitle.className = "ra-sublabel";
      sTitle.textContent = "Sample Answer";
      const sText = document.createElement("p");
      sText.className = "ip-sample-copy";
      sText.textContent = q.sampleAnswer || "";
      sampleWrap.appendChild(sTitle);
      sampleWrap.appendChild(sText);

      const practiceBtn = document.createElement("button");
      practiceBtn.type = "button";
      practiceBtn.className = "btn-secondary btn-compact ip-practice-btn";
      practiceBtn.textContent = "Practice This Question in Mock Mode";
      practiceBtn.addEventListener("click", () => {
        ipState.currentIndex = idx;
        ipState.showSampleAnswer = false;
        switchMode("mock");
        renderCurrentMockQuestion();
      });

      card.appendChild(sampleWrap);
      card.appendChild(practiceBtn);
      els.questionBankList.appendChild(card);
    });
  }

  function renderSession(session) {
    ipState.activeSession = session;
    if (!session) {
      els.workspaceRoot.classList.add("hidden");
      els.emptyState.classList.remove("hidden");
      renderSavedDropdown();
      return;
    }

    els.emptyState.classList.add("hidden");
    els.workspaceRoot.classList.remove("hidden");
    els.sessionTitle.textContent = session.title;
    els.sessionMeta.textContent = `${session.categoryLabel} · ${session.experienceLevelLabel || session.experienceLevel} · ${(session.questions || []).length} questions`;
    els.disclaimerText.textContent =
      session.disclaimer ||
      "Practice questions and sample answers are generated as structured preparation guidance only. They are not guaranteed to appear in actual employer interviews.";

    renderSavedDropdown();
    renderCurrentMockQuestion();
    renderQuestionBank();
  }

  async function fetchSavedSessions() {
    try {
      const res = await fetch("/api/interview/sessions");
      if (!res.ok) return;
      const data = await res.json().catch(() => ({}));
      ipState.savedList = Array.isArray(data.sessions) ? data.sessions : [];
      renderSavedDropdown();
    } catch {
      // Non-fatal
    }
  }

  async function loadSession(id) {
    hideBanner();
    try {
      const res = await fetch(`/api/interview/sessions/${id}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.session) {
        throw new Error(data.error || "Unable to load interview session.");
      }
      ipState.currentIndex = 0;
      ipState.showSampleAnswer = false;
      renderSession(data.session);
    } catch (err) {
      showBanner(err.message || "Failed to load interview session.", "error");
    }
  }

  async function handleGenerate() {
    if (ipState.isGenerating) return;
    hideBanner();

    ipState.isGenerating = true;
    els.generateBtn.disabled = true;
    els.loadingBox.classList.remove("hidden");

    try {
      const res = await fetch("/api/interview/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category: els.categorySelect.value,
          experienceLevel: els.levelSelect.value,
          targetRole: els.targetRoleInput.value.trim(),
          questionCount: Number(els.countSelect.value || 5),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.session) {
        throw new Error(data.error || `Generation failed (HTTP ${res.status}).`);
      }

      ipState.currentIndex = 0;
      ipState.showSampleAnswer = false;
      await fetchSavedSessions();
      renderSession(data.session);
      switchMode("mock");
      showBanner(
        "Interview preparation pack ready. Answer questions in Mock Interview mode or browse the Question Bank & Prep Tips.",
        "success",
      );
    } catch (err) {
      showBanner(err.message || "Unable to generate interview session.", "error");
    } finally {
      ipState.isGenerating = false;
      els.generateBtn.disabled = false;
      els.loadingBox.classList.add("hidden");
    }
  }

  async function handleSubmitAnswer() {
    if (ipState.isSubmitting || !ipState.activeSession) return;
    hideBanner();

    const answer = els.answerInput.value.trim();
    if (answer.length < 12) {
      showBanner("Please write at least 12 characters in your answer before submitting for feedback.", "error");
      els.answerInput.focus();
      return;
    }

    ipState.isSubmitting = true;
    els.submitAnswerBtn.disabled = true;
    els.evaluatingBox.classList.remove("hidden");

    try {
      const res = await fetch(
        `/api/interview/sessions/${ipState.activeSession.id}/answer`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            questionIndex: ipState.currentIndex,
            answer,
          }),
        },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.attempt) {
        throw new Error(data.error || `Evaluation failed (HTTP ${res.status}).`);
      }

      if (!Array.isArray(ipState.activeSession.attempts)) {
        ipState.activeSession.attempts = [];
      }
      ipState.activeSession.attempts.push(data.attempt);
      renderCurrentMockQuestion();
      await fetchSavedSessions();
      showBanner("Answer evaluated! Review the constructive feedback and suggestions below.", "success");
    } catch (err) {
      showBanner(err.message || "Unable to evaluate your answer.", "error");
    } finally {
      ipState.isSubmitting = false;
      els.submitAnswerBtn.disabled = false;
      els.evaluatingBox.classList.add("hidden");
    }
  }

  async function handleDeleteConfirmed() {
    if (!ipState.activeSession) return;
    hideBanner();
    try {
      const res = await fetch(`/api/interview/sessions/${ipState.activeSession.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || "Unable to delete interview session.");
      }
      renderSession(null);
      await fetchSavedSessions();
      showBanner("Interview session deleted.", "success");
    } catch (err) {
      showBanner(err.message || "Failed to delete session.", "error");
    }
  }

  function bindEvents() {
    els.bannerDismissBtn.addEventListener("click", hideBanner);
    els.newBtn.addEventListener("click", () => {
      hideBanner();
      renderSession(null);
    });
    els.generateBtn.addEventListener("click", handleGenerate);
    els.submitAnswerBtn.addEventListener("click", handleSubmitAnswer);

    els.modeMockBtn.addEventListener("click", () => switchMode("mock"));
    els.modeBankBtn.addEventListener("click", () => switchMode("bank"));

    els.toggleSampleBtn.addEventListener("click", () => {
      ipState.showSampleAnswer = !ipState.showSampleAnswer;
      els.sampleBox.classList.toggle("hidden", !ipState.showSampleAnswer);
      els.toggleSampleBtn.textContent = ipState.showSampleAnswer
        ? "Hide Sample Answer"
        : "Reveal Sample Answer";
    });

    els.prevQuestionBtn.addEventListener("click", () => {
      if (ipState.currentIndex > 0) {
        ipState.currentIndex -= 1;
        ipState.showSampleAnswer = false;
        renderCurrentMockQuestion();
      }
    });
    els.nextQuestionBtn.addEventListener("click", () => {
      const total = ipState.activeSession ? ipState.activeSession.questions.length : 0;
      if (ipState.currentIndex < total - 1) {
        ipState.currentIndex += 1;
        ipState.showSampleAnswer = false;
        renderCurrentMockQuestion();
      }
    });

    els.savedSelect.addEventListener("change", () => {
      const val = els.savedSelect.value;
      if (!val) {
        renderSession(null);
        return;
      }
      loadSession(Number(val));
    });

    els.deleteBtn.addEventListener("click", () => {
      if (!ipState.activeSession) return;
      const title = ipState.activeSession.title || "this interview session";
      if (typeof ipState.confirmOpener === "function") {
        ipState.confirmOpener(
          "Delete Interview Session",
          `Remove "${title}" and its mock answers from history?`,
          "Delete",
          handleDeleteConfirmed,
        );
      } else {
        handleDeleteConfirmed();
      }
    });
  }

  window.JobNovaInterviewPrep = {
    init(openConfirmFn) {
      ipState.confirmOpener = openConfirmFn;
      bindEvents();
      window.addEventListener("jobnova:auth-changed", (event) => {
        if (event.detail && event.detail.authenticated) {
          fetchSavedSessions();
        } else {
          renderSession(null);
          hideBanner();
          ipState.savedList = [];
          els.savedSelect.innerHTML = '<option value="">No saved sessions yet</option>';
        }
      });
      if (window.JobNovaAuth && window.JobNovaAuth.isAuthenticated()) {
        fetchSavedSessions();
      }
    },
    onOpen() {
      fetchSavedSessions();
    },
  };
})();
