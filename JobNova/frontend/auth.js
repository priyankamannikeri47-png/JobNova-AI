(() => {
  "use strict";

  const nativeFetch = window.fetch.bind(window);

  // Keep session bearer token strictly in JS memory (never localStorage or sessionStorage)
  const authState = {
    token: null,
    user: null,
    profile: null,
    stats: null,
    sessions: [],
    mode: "login", // "login" | "register"
    isSubmitting: false,
    confirmOpener: null,
  };

  const els = {
    authGate: document.getElementById("authGate"),
    authTabLogin: document.getElementById("authTabLogin"),
    authTabRegister: document.getElementById("authTabRegister"),
    authErrorBox: document.getElementById("authErrorBox"),
    authErrorText: document.getElementById("authErrorText"),
    loginForm: document.getElementById("authLoginForm"),
    loginEmail: document.getElementById("loginEmailInput"),
    loginPassword: document.getElementById("loginPasswordInput"),
    loginSubmitBtn: document.getElementById("loginSubmitBtn"),
    registerForm: document.getElementById("authRegisterForm"),
    registerName: document.getElementById("registerNameInput"),
    registerEmail: document.getElementById("registerEmailInput"),
    registerTargetRole: document.getElementById("registerTargetRoleInput"),
    registerPassword: document.getElementById("registerPasswordInput"),
    registerConfirm: document.getElementById("registerConfirmInput"),
    registerSubmitBtn: document.getElementById("registerSubmitBtn"),
    sidebarUserAvatar: document.getElementById("sidebarUserAvatar"),
    sidebarUserName: document.getElementById("sidebarUserName"),
    sidebarUserEmail: document.getElementById("sidebarUserEmail"),
    sidebarProfileBtn: document.getElementById("sidebarProfileBtn"),
    sidebarLogoutBtn: document.getElementById("sidebarLogoutBtn"),
    profileView: document.getElementById("profileView"),
    profileBanner: document.getElementById("profileStatusBanner"),
    profileBannerText: document.getElementById("profileStatusText"),
    profileBannerDismiss: document.getElementById("profileBannerDismissBtn"),
    profileRefreshBtn: document.getElementById("profileRefreshBtn"),
    profileLogoutBtn: document.getElementById("profileLogoutBtn"),
    statConversations: document.getElementById("statConversations"),
    statMessages: document.getElementById("statMessages"),
    statResumes: document.getElementById("statResumes"),
    statCoverLetters: document.getElementById("statCoverLetters"),
    statAnalyses: document.getElementById("statAnalyses"),
    statInterviews: document.getElementById("statInterviews"),
    profileForm: document.getElementById("userProfileForm"),
    pfFullName: document.getElementById("pfFullName"),
    pfEmail: document.getElementById("pfEmail"),
    pfHeadline: document.getElementById("pfHeadline"),
    pfPhone: document.getElementById("pfPhone"),
    pfLocation: document.getElementById("pfLocation"),
    pfEducationLevel: document.getElementById("pfEducationLevel"),
    pfUniversity: document.getElementById("pfUniversity"),
    pfGraduationYear: document.getElementById("pfGraduationYear"),
    pfTargetRole: document.getElementById("pfTargetRole"),
    pfSkillsSummary: document.getElementById("pfSkillsSummary"),
    pfBio: document.getElementById("pfBio"),
    pfLinkedinUrl: document.getElementById("pfLinkedinUrl"),
    pfPortfolioUrl: document.getElementById("pfPortfolioUrl"),
    pfSaveBtn: document.getElementById("pfSaveBtn"),
    passwordForm: document.getElementById("changePasswordForm"),
    pwCurrent: document.getElementById("pwCurrentInput"),
    pwNew: document.getElementById("pwNewInput"),
    pwConfirm: document.getElementById("pwConfirmInput"),
    pwSaveBtn: document.getElementById("pwSaveBtn"),
    sessionsTableBody: document.getElementById("authSessionsTableBody"),
    logoutAllOthersBtn: document.getElementById("logoutAllOthersBtn"),
  };

  function getInitials(name) {
    const parts = String(name || "User")
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    if (!parts.length) return "JN";
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }

  function formatTs(raw) {
    if (!raw) return "—";
    return String(raw).replace("T", " ").slice(0, 16);
  }

  function showAuthError(message) {
    els.authErrorText.textContent = message;
    els.authErrorBox.classList.remove("hidden");
  }

  function clearAuthError() {
    els.authErrorText.textContent = "";
    els.authErrorBox.classList.add("hidden");
  }

  function showProfileBanner(message, type = "info") {
    els.profileBannerText.textContent = message;
    els.profileBanner.classList.remove("hidden", "is-error", "is-success");
    if (type === "error") els.profileBanner.classList.add("is-error");
    if (type === "success") els.profileBanner.classList.add("is-success");
  }

  function hideProfileBanner() {
    els.profileBanner.classList.add("hidden");
    els.profileBannerText.textContent = "";
    els.profileBanner.classList.remove("is-error", "is-success");
  }

  function setAuthMode(mode) {
    authState.mode = mode;
    clearAuthError();
    const isLogin = mode === "login";
    els.authTabLogin.classList.toggle("active", isLogin);
    els.authTabRegister.classList.toggle("active", !isLogin);
    els.authTabLogin.setAttribute("aria-selected", String(isLogin));
    els.authTabRegister.setAttribute("aria-selected", String(!isLogin));
    els.loginForm.classList.toggle("hidden", !isLogin);
    els.registerForm.classList.toggle("hidden", isLogin);
    if (isLogin) {
      els.loginEmail.focus();
    } else {
      els.registerName.focus();
    }
  }

  function renderAuthChrome() {
    const signedIn = Boolean(authState.token && authState.user);
    els.authGate.classList.toggle("hidden", signedIn);
    if (signedIn) {
      els.sidebarUserAvatar.textContent = getInitials(authState.user.fullName);
      els.sidebarUserName.textContent = authState.user.fullName || "JobNova User";
      els.sidebarUserEmail.textContent = authState.user.email || "";
    } else {
      els.sidebarUserAvatar.textContent = "JN";
      els.sidebarUserName.textContent = "Guest";
      els.sidebarUserEmail.textContent = "Sign in to sync data";
    }
  }

  function populateProfileForm() {
    const user = authState.user;
    const pf = authState.profile || {};
    const stats = authState.stats || {};

    els.statConversations.textContent = String(stats.conversations ?? 0);
    els.statMessages.textContent = String(stats.messages ?? 0);
    els.statResumes.textContent = String(stats.resumes ?? 0);
    els.statCoverLetters.textContent = String(stats.coverLetters ?? 0);
    els.statAnalyses.textContent = String((stats.resumeAnalyses ?? 0) + (stats.jdAnalyses ?? 0));
    els.statInterviews.textContent = String(stats.interviewSessions ?? 0);

    if (!user) return;
    els.pfFullName.value = user.fullName || "";
    els.pfEmail.value = user.email || "";
    els.pfHeadline.value = pf.headline || "";
    els.pfPhone.value = pf.phone || "";
    els.pfLocation.value = pf.location || "";
    els.pfEducationLevel.value = pf.educationLevel || "";
    els.pfUniversity.value = pf.university || "";
    els.pfGraduationYear.value = pf.graduationYear || "";
    els.pfTargetRole.value = pf.targetRole || "";
    els.pfSkillsSummary.value = pf.skillsSummary || "";
    els.pfBio.value = pf.bio || "";
    els.pfLinkedinUrl.value = pf.linkedinUrl || "";
    els.pfPortfolioUrl.value = pf.portfolioUrl || "";
  }

  function renderSessionsTable() {
    els.sessionsTableBody.innerHTML = "";
    if (!authState.sessions.length) {
      const tr = document.createElement("tr");
      const td = document.createElement("td");
      td.colSpan = 5;
      td.className = "history-empty-cell";
      td.textContent = "No active or recent sessions recorded.";
      tr.appendChild(td);
      els.sessionsTableBody.appendChild(tr);
      return;
    }

    authState.sessions.forEach((sess) => {
      const tr = document.createElement("tr");

      const deviceTd = document.createElement("td");
      const label = document.createElement("span");
      label.textContent = sess.userAgent || "Web Browser";
      deviceTd.appendChild(label);
      if (sess.isCurrent) {
        const badge = document.createElement("span");
        badge.className = "profile-current-tag";
        badge.textContent = "Current";
        deviceTd.appendChild(badge);
      }

      const createdTd = document.createElement("td");
      createdTd.className = "tabular-nums";
      createdTd.textContent = formatTs(sess.createdAt);

      const seenTd = document.createElement("td");
      seenTd.className = "tabular-nums";
      seenTd.textContent = formatTs(sess.lastSeenAt);

      const statusTd = document.createElement("td");
      statusTd.textContent = sess.revokedAt ? "Signed Out" : sess.isActive ? "Active" : "Expired";

      const actionTd = document.createElement("td");
      if (sess.isActive && !sess.isCurrent) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "btn-secondary btn-compact";
        btn.textContent = "Revoke";
        btn.addEventListener("click", () => revokeSession(sess.id));
        actionTd.appendChild(btn);
      } else {
        actionTd.textContent = sess.isCurrent ? "In Use" : "—";
      }

      tr.appendChild(deviceTd);
      tr.appendChild(createdTd);
      tr.appendChild(seenTd);
      tr.appendChild(statusTd);
      tr.appendChild(actionTd);
      els.sessionsTableBody.appendChild(tr);
    });
  }

  function clearAllUserInputsAndEmitLogout(expiredMessage = "") {
    authState.token = null;
    authState.user = null;
    authState.profile = null;
    authState.stats = null;
    authState.sessions = [];
    els.loginPassword.value = "";
    els.registerPassword.value = "";
    els.registerConfirm.value = "";
    els.pwCurrent.value = "";
    els.pwNew.value = "";
    els.pwConfirm.value = "";
    hideProfileBanner();
    try {
      localStorage.removeItem("jobnova_analyzer_records");
    } catch {
      // Ignore storage access errors
    }
    renderAuthChrome();
    populateProfileForm();
    renderSessionsTable();
    window.dispatchEvent(
      new CustomEvent("jobnova:auth-changed", {
        detail: { authenticated: false, user: null },
      }),
    );
    if (expiredMessage) {
      showAuthError(expiredMessage);
    }
  }

  function handleSessionExpired() {
    clearAllUserInputsAndEmitLogout("Your session expired or was signed out. Please sign in again.");
  }

  // Same-origin /api/ fetch wrapper that injects Bearer token from JS memory
  async function jobnovaAuthFetch(input, init) {
    const urlStr = typeof input === "string" ? input : input && input.url ? input.url : "";
    if (!urlStr.startsWith("/api/")) {
      return nativeFetch(input, init);
    }

    const nextInit = { ...(init || {}) };
    const headers = new Headers(
      nextInit.headers || (input instanceof Request ? input.headers : undefined) || {},
    );
    if (authState.token && !headers.has("Authorization")) {
      headers.set("Authorization", `Bearer ${authState.token}`);
    }
    nextInit.headers = headers;

    const response = await nativeFetch(input, nextInit);
    const isAuthAttempt = urlStr === "/api/auth/login" || urlStr === "/api/auth/register";
    if (response.status === 401 && !isAuthAttempt && authState.token) {
      handleSessionExpired();
    }
    return response;
  }

  window.jobnovaFetch = jobnovaAuthFetch;
  try {
    const desc = Object.getOwnPropertyDescriptor(window, "fetch");
    if (!desc || desc.writable) {
      window.fetch = jobnovaAuthFetch;
    } else if (desc.configurable) {
      Object.defineProperty(window, "fetch", {
        value: jobnovaAuthFetch,
        configurable: true,
        writable: true,
      });
    }
  } catch {
    // Environments with a non-configurable getter-only window.fetch will skip patching.
  }

  function applyAuthSession(payload) {
    authState.token = payload.token;
    authState.user = payload.user;
    authState.profile = payload.profile || {};
    authState.stats = payload.stats || {};
    clearAuthError();
    els.loginPassword.value = "";
    els.registerPassword.value = "";
    els.registerConfirm.value = "";
    renderAuthChrome();
    populateProfileForm();
    window.dispatchEvent(
      new CustomEvent("jobnova:auth-changed", {
        detail: { authenticated: true, user: authState.user, profile: authState.profile },
      }),
    );
  }

  async function submitLogin(event) {
    event.preventDefault();
    if (authState.isSubmitting) return;
    clearAuthError();

    const email = (els.loginEmail.value || "").trim().toLowerCase();
    const password = els.loginPassword.value || "";
    if (!email || !password) {
      showAuthError("Please enter both your email address and password.");
      return;
    }

    authState.isSubmitting = true;
    els.loginSubmitBtn.disabled = true;
    els.loginSubmitBtn.textContent = "Signing in...";
    try {
      const res = await nativeFetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.token || !data.user) {
        throw new Error(data.error || "Unable to sign in. Please verify your credentials.");
      }
      applyAuthSession(data);
    } catch (err) {
      showAuthError(err.message || "Login failed. Please try again.");
    } finally {
      authState.isSubmitting = false;
      els.loginSubmitBtn.disabled = false;
      els.loginSubmitBtn.textContent = "Sign In";
    }
  }

  async function submitRegister(event) {
    event.preventDefault();
    if (authState.isSubmitting) return;
    clearAuthError();

    const fullName = (els.registerName.value || "").trim();
    const email = (els.registerEmail.value || "").trim().toLowerCase();
    const targetRole = (els.registerTargetRole.value || "").trim();
    const password = els.registerPassword.value || "";
    const confirm = els.registerConfirm.value || "";

    if (fullName.length < 2) {
      showAuthError("Please enter your full name (at least 2 characters).");
      return;
    }
    if (!email) {
      showAuthError("Please enter a valid email address.");
      return;
    }
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      showAuthError("Password must be at least 8 characters and include a letter and number.");
      return;
    }
    if (password !== confirm) {
      showAuthError("Password confirmation does not match.");
      return;
    }

    authState.isSubmitting = true;
    els.registerSubmitBtn.disabled = true;
    els.registerSubmitBtn.textContent = "Creating account...";
    try {
      const res = await nativeFetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fullName, email, targetRole, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.token || !data.user) {
        throw new Error(data.error || "Unable to create account.");
      }
      applyAuthSession(data);
    } catch (err) {
      showAuthError(err.message || "Registration failed. Please try again.");
    } finally {
      authState.isSubmitting = false;
      els.registerSubmitBtn.disabled = false;
      els.registerSubmitBtn.textContent = "Create Account";
    }
  }

  async function performLogout() {
    const token = authState.token;
    if (token) {
      try {
        await nativeFetch("/api/auth/logout", {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
        });
      } catch {
        // Always clear client session state even if network call fails
      }
    }
    clearAllUserInputsAndEmitLogout("");
  }

  function requestLogout() {
    if (!authState.token) return;
    if (typeof authState.confirmOpener === "function") {
      authState.confirmOpener(
        "Sign Out of JobNova AI",
        "Sign out of your account on this browser? Your saved conversations, resumes, and cover letters remain safely stored in your account.",
        "Sign Out",
        performLogout,
      );
    } else {
      performLogout();
    }
  }

  async function loadProfileAndSessions() {
    if (!authState.token) return;
    try {
      const [meRes, sessRes] = await Promise.all([
        window.fetch("/api/profile"),
        window.fetch("/api/auth/sessions"),
      ]);
      if (meRes.ok) {
        const meData = await meRes.json().catch(() => ({}));
        if (meData.user) authState.user = meData.user;
        if (meData.profile) authState.profile = meData.profile;
        if (meData.stats) authState.stats = meData.stats;
        renderAuthChrome();
        populateProfileForm();
      }
      if (sessRes.ok) {
        const sessData = await sessRes.json().catch(() => ({}));
        authState.sessions = Array.isArray(sessData.sessions) ? sessData.sessions : [];
        renderSessionsTable();
      }
    } catch {
      // Keep current rendered values on transient failures
    }
  }

  async function saveProfile(event) {
    event.preventDefault();
    if (!authState.token) return;
    hideProfileBanner();

    els.pfSaveBtn.disabled = true;
    els.pfSaveBtn.textContent = "Saving...";
    try {
      const res = await window.fetch("/api/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: els.pfFullName.value.trim(),
          headline: els.pfHeadline.value.trim(),
          phone: els.pfPhone.value.trim(),
          location: els.pfLocation.value.trim(),
          educationLevel: els.pfEducationLevel.value.trim(),
          university: els.pfUniversity.value.trim(),
          graduationYear: els.pfGraduationYear.value.trim(),
          targetRole: els.pfTargetRole.value.trim(),
          skillsSummary: els.pfSkillsSummary.value.trim(),
          bio: els.pfBio.value.trim(),
          linkedinUrl: els.pfLinkedinUrl.value.trim(),
          portfolioUrl: els.pfPortfolioUrl.value.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Unable to update profile.");
      }
      if (data.user) authState.user = data.user;
      if (data.profile) authState.profile = data.profile;
      if (data.stats) authState.stats = data.stats;
      renderAuthChrome();
      populateProfileForm();
      showProfileBanner("Profile saved successfully.", "success");
    } catch (err) {
      showProfileBanner(err.message || "Unable to save profile.", "error");
    } finally {
      els.pfSaveBtn.disabled = false;
      els.pfSaveBtn.textContent = "Save Profile";
    }
  }

  async function updatePassword(event) {
    event.preventDefault();
    if (!authState.token) return;
    hideProfileBanner();

    const currentPassword = els.pwCurrent.value || "";
    const newPassword = els.pwNew.value || "";
    const confirm = els.pwConfirm.value || "";

    if (!currentPassword) {
      showProfileBanner("Please enter your current password.", "error");
      return;
    }
    if (newPassword.length < 8 || !/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) {
      showProfileBanner("New password must be at least 8 characters and include a letter and number.", "error");
      return;
    }
    if (newPassword !== confirm) {
      showProfileBanner("New password and confirmation do not match.", "error");
      return;
    }

    els.pwSaveBtn.disabled = true;
    els.pwSaveBtn.textContent = "Updating...";
    try {
      const res = await window.fetch("/api/auth/password", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Unable to update password.");
      }
      els.pwCurrent.value = "";
      els.pwNew.value = "";
      els.pwConfirm.value = "";
      showProfileBanner(data.message || "Password updated securely.", "success");
      await loadProfileAndSessions();
    } catch (err) {
      showProfileBanner(err.message || "Unable to change password.", "error");
    } finally {
      els.pwSaveBtn.disabled = false;
      els.pwSaveBtn.textContent = "Update Password";
    }
  }

  async function revokeSession(sessionId) {
    hideProfileBanner();
    try {
      const res = await window.fetch(`/api/auth/sessions/${sessionId}`, { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Unable to revoke session.");
      }
      showProfileBanner("Session signed out.", "success");
      await loadProfileAndSessions();
    } catch (err) {
      showProfileBanner(err.message || "Failed to revoke session.", "error");
    }
  }

  async function revokeOtherSessions() {
    hideProfileBanner();
    try {
      const res = await window.fetch("/api/auth/logout-all", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ keepCurrent: true }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Unable to sign out other sessions.");
      }
      showProfileBanner(
        data.revokedCount > 0
          ? `Signed out ${data.revokedCount} other session(s).`
          : "No other active sessions found.",
        "success",
      );
      await loadProfileAndSessions();
    } catch (err) {
      showProfileBanner(err.message || "Failed to sign out other sessions.", "error");
    }
  }

  function bindEvents() {
    els.authTabLogin.addEventListener("click", () => setAuthMode("login"));
    els.authTabRegister.addEventListener("click", () => setAuthMode("register"));
    els.loginForm.addEventListener("submit", submitLogin);
    els.registerForm.addEventListener("submit", submitRegister);
    els.sidebarLogoutBtn.addEventListener("click", requestLogout);
    els.profileLogoutBtn.addEventListener("click", requestLogout);
    els.profileRefreshBtn.addEventListener("click", loadProfileAndSessions);
    els.profileBannerDismiss.addEventListener("click", hideProfileBanner);
    els.profileForm.addEventListener("submit", saveProfile);
    els.passwordForm.addEventListener("submit", updatePassword);
    els.logoutAllOthersBtn.addEventListener("click", revokeOtherSessions);
  }

  window.JobNovaAuth = {
    init(confirmOpener, navigateCallback) {
      authState.confirmOpener = confirmOpener;
      bindEvents();
      els.sidebarProfileBtn.addEventListener("click", () => {
        if (typeof navigateCallback === "function") {
          navigateCallback("profile");
        }
      });
      renderAuthChrome();
    },
    isAuthenticated() {
      return Boolean(authState.token && authState.user);
    },
    getUser() {
      return authState.user;
    },
    onOpenProfile() {
      hideProfileBanner();
      loadProfileAndSessions();
    },
  };
})();
