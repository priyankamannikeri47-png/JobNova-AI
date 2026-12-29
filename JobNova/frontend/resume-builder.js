(() => {
  "use strict";

  const SKILL_GROUPS = [
    { key: "programmingLanguages", label: "Programming Languages", placeholder: "e.g., Python, Java, JavaScript" },
    { key: "technicalSkills", label: "Technical Skills", placeholder: "e.g., REST APIs, Data Structures, React" },
    { key: "devTools", label: "Development Tools", placeholder: "e.g., Git, Docker, VS Code" },
    { key: "databases", label: "Databases", placeholder: "e.g., SQLite, PostgreSQL, MongoDB" },
    { key: "softSkills", label: "Soft Skills", placeholder: "e.g., Team Collaboration, Problem Solving" },
  ];

  function createEmptyResumeState() {
    return {
      title: "",
      resumeType: "fresher",
      templateId: "modern-professional",
      personal: {
        fullName: "",
        email: "",
        phone: "",
        location: "",
        linkedin: "",
        github: "",
        portfolio: "",
        objective: "",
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

  const rbState = {
    activeResumeId: null,
    savedResumes: [],
    data: createEmptyResumeState(),
    generated: null,
    isBusy: false,
    confirmOpener: null,
  };

  const els = {
    savedSelect: document.getElementById("rbSavedSelect"),
    newBtn: document.getElementById("rbNewBtn"),
    saveBtn: document.getElementById("rbSaveBtn"),
    deleteBtn: document.getElementById("rbDeleteBtn"),
    generateBtn: document.getElementById("rbGenerateBtn"),
    downloadPdfBtn: document.getElementById("rbDownloadPdfBtn"),
    statusBanner: document.getElementById("rbStatusBanner"),
    statusText: document.getElementById("rbStatusText"),
    bannerDismissBtn: document.getElementById("rbBannerDismissBtn"),
    titleInput: document.getElementById("rbTitleInput"),
    typeSelect: document.getElementById("rbTypeSelect"),
    templateSelect: document.getElementById("rbTemplateSelect"),
    fullNameInput: document.getElementById("rbFullNameInput"),
    emailInput: document.getElementById("rbEmailInput"),
    phoneInput: document.getElementById("rbPhoneInput"),
    locationInput: document.getElementById("rbLocationInput"),
    linkedinInput: document.getElementById("rbLinkedinInput"),
    githubInput: document.getElementById("rbGithubInput"),
    portfolioInput: document.getElementById("rbPortfolioInput"),
    objectiveInput: document.getElementById("rbObjectiveInput"),
    regenObjectiveBtn: document.getElementById("rbRegenObjectiveBtn"),
    regenSkillsBtn: document.getElementById("rbRegenSkillsBtn"),
    regenProjectsBtn: document.getElementById("rbRegenProjectsBtn"),
    regenExperienceBtn: document.getElementById("rbRegenExperienceBtn"),
    addEducationBtn: document.getElementById("rbAddEducationBtn"),
    educationList: document.getElementById("rbEducationList"),
    skillsContainer: document.getElementById("rbSkillsContainer"),
    addProjectBtn: document.getElementById("rbAddProjectBtn"),
    projectsList: document.getElementById("rbProjectsList"),
    addExperienceBtn: document.getElementById("rbAddExperienceBtn"),
    experienceList: document.getElementById("rbExperienceList"),
    addCertBtn: document.getElementById("rbAddCertBtn"),
    certificationsList: document.getElementById("rbCertificationsList"),
    addAchievementBtn: document.getElementById("rbAddAchievementBtn"),
    achievementsList: document.getElementById("rbAchievementsList"),
    previewModeBadge: document.getElementById("rbPreviewModeBadge"),
    resetGeneratedBtn: document.getElementById("rbResetGeneratedBtn"),
    templatePills: document.querySelectorAll("[data-rb-template]"),
    aiNotesBox: document.getElementById("rbAiNotesBox"),
    aiNotesList: document.getElementById("rbAiNotesList"),
    previewSheet: document.getElementById("rbPreviewSheet"),
  };

  function showBanner(message, type = "info") {
    els.statusText.textContent = message;
    els.statusBanner.classList.remove("hidden", "is-error", "is-success");
    if (type === "error") els.statusBanner.classList.add("is-error");
    if (type === "success") els.statusBanner.classList.add("is-success");
  }

  function hideBanner() {
    els.statusBanner.classList.add("hidden");
    els.statusText.textContent = "";
    els.statusBanner.classList.remove("is-error", "is-success");
  }

  function isSafeHttpUrl(rawUrl) {
    if (!rawUrl) return false;
    try {
      const parsed = new URL(rawUrl);
      return parsed.protocol === "http:" || parsed.protocol === "https:";
    } catch {
      return false;
    }
  }

  function setBusy(busy, activeLabel = "") {
    rbState.isBusy = busy;
    els.generateBtn.disabled = busy;
    els.saveBtn.disabled = busy;
    els.downloadPdfBtn.disabled = busy;
    els.regenObjectiveBtn.disabled = busy;
    els.regenSkillsBtn.disabled = busy;
    els.regenProjectsBtn.disabled = busy;
    els.regenExperienceBtn.disabled = busy;
    els.generateBtn.textContent = busy && activeLabel ? activeLabel : "Generate AI Resume";
  }

  function validateClientForm() {
    const p = rbState.data.personal;
    if (!p.fullName.trim()) {
      els.fullNameInput.focus();
      return "Please enter your Full Name before continuing.";
    }
    if (!p.email.trim() || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(p.email.trim())) {
      els.emailInput.focus();
      return "Please enter a valid Email Address before continuing.";
    }
    for (const [val, label] of [
      [p.linkedin, "LinkedIn profile"],
      [p.github, "GitHub profile"],
      [p.portfolio, "Portfolio website"],
    ]) {
      if (val.trim() && !isSafeHttpUrl(val.trim())) {
        return `${label} must start with https:// or http://`;
      }
    }
    return null;
  }

  function createLabeledField(labelText, value, onInput, options = {}) {
    const wrap = document.createElement("div");
    wrap.className = `rb-field ${options.fullSpan ? "full-span" : ""}`;

    const label = document.createElement("label");
    label.textContent = labelText;

    let control;
    if (options.multiline) {
      control = document.createElement("textarea");
      control.rows = options.rows || 2;
      control.value = value || "";
    } else if (options.selectOptions) {
      control = document.createElement("select");
      options.selectOptions.forEach((opt) => {
        const optionEl = document.createElement("option");
        optionEl.value = opt.value;
        optionEl.textContent = opt.label;
        control.appendChild(optionEl);
      });
      control.value = value || options.selectOptions[0].value;
    } else {
      control = document.createElement("input");
      control.type = options.type || "text";
      control.value = value || "";
    }

    if (options.placeholder) control.placeholder = options.placeholder;
    const evt = options.selectOptions ? "change" : "input";
    control.addEventListener(evt, (e) => {
      onInput(e.target.value);
      renderPreview();
    });

    wrap.appendChild(label);
    wrap.appendChild(control);
    return wrap;
  }

  function renderEducationList() {
    els.educationList.innerHTML = "";
    const items = rbState.data.education;
    if (!items.length) {
      const hint = document.createElement("p");
      hint.className = "rb-empty-hint";
      hint.textContent = "No education entries added yet. Click '+ Add Education' to add a degree or qualification.";
      els.educationList.appendChild(hint);
      return;
    }

    items.forEach((edu, index) => {
      const card = document.createElement("div");
      card.className = "rb-repeater-item";

      const head = document.createElement("div");
      head.className = "rb-repeater-head";
      const lbl = document.createElement("span");
      lbl.className = "rb-repeater-label";
      lbl.textContent = `Education #${index + 1}`;
      const removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.className = "btn-danger-outline btn-compact";
      removeBtn.textContent = "Remove";
      removeBtn.addEventListener("click", () => {
        rbState.data.education.splice(index, 1);
        renderEducationList();
        renderPreview();
      });
      head.appendChild(lbl);
      head.appendChild(removeBtn);

      const grid = document.createElement("div");
      grid.className = "rb-field-grid two-col";
      grid.appendChild(createLabeledField("Degree / Program", edu.degree, (v) => { edu.degree = v; }, { placeholder: "e.g., Bachelor of Computer Applications (BCA)" }));
      grid.appendChild(createLabeledField("Institution Name", edu.institution, (v) => { edu.institution = v; }, { placeholder: "e.g., St. Xavier's College" }));
      grid.appendChild(createLabeledField("University / Board", edu.university, (v) => { edu.university = v; }, { placeholder: "e.g., Bangalore University" }));
      grid.appendChild(createLabeledField("Graduation Year", edu.graduationYear, (v) => { edu.graduationYear = v; }, { placeholder: "e.g., 2026" }));
      grid.appendChild(createLabeledField("Percentage or CGPA", edu.score, (v) => { edu.score = v; }, { placeholder: "e.g., 8.7 CGPA or 86%", fullSpan: true }));

      card.appendChild(head);
      card.appendChild(grid);
      els.educationList.appendChild(card);
    });
  }

  function renderSkillsSection() {
    els.skillsContainer.innerHTML = "";
    SKILL_GROUPS.forEach((group) => {
      const groupWrap = document.createElement("div");
      groupWrap.className = "rb-skill-group";

      const label = document.createElement("span");
      label.className = "rb-skill-group-label";
      label.textContent = group.label;

      const inputRow = document.createElement("div");
      inputRow.className = "rb-skill-input-row";

      const input = document.createElement("input");
      input.type = "text";
      input.placeholder = `${group.placeholder} (comma-separated or Enter)`;

      const addBtn = document.createElement("button");
      addBtn.type = "button";
      addBtn.className = "btn-secondary btn-compact";
      addBtn.textContent = "Add";

      const addSkillTokens = () => {
        const raw = input.value.trim();
        if (!raw) return;
        const tokens = raw.split(",").map((s) => s.trim()).filter(Boolean);
        const list = rbState.data.skills[group.key];
        tokens.forEach((t) => {
          if (!list.some((existing) => existing.toLowerCase() === t.toLowerCase())) {
            list.push(t);
          }
        });
        input.value = "";
        renderSkillsSection();
        renderPreview();
      };

      addBtn.addEventListener("click", addSkillTokens);
      input.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          addSkillTokens();
        }
      });

      inputRow.appendChild(input);
      inputRow.appendChild(addBtn);

      const chips = document.createElement("div");
      chips.className = "rb-chips-list";
      const currentSkills = rbState.data.skills[group.key] || [];
      currentSkills.forEach((skill, idx) => {
        const chip = document.createElement("span");
        chip.className = "rb-chip";
        const txt = document.createElement("span");
        txt.textContent = skill;
        const del = document.createElement("button");
        del.type = "button";
        del.setAttribute("aria-label", `Remove ${skill}`);
        del.textContent = "×";
        del.addEventListener("click", () => {
          rbState.data.skills[group.key].splice(idx, 1);
          renderSkillsSection();
          renderPreview();
        });
        chip.appendChild(txt);
        chip.appendChild(del);
        chips.appendChild(chip);
      });

      groupWrap.appendChild(label);
      groupWrap.appendChild(inputRow);
      groupWrap.appendChild(chips);
      els.skillsContainer.appendChild(groupWrap);
    });
  }

  function renderProjectsList() {
    els.projectsList.innerHTML = "";
    const items = rbState.data.projects;
    if (!items.length) {
      const hint = document.createElement("p");
      hint.className = "rb-empty-hint";
      hint.textContent = "No projects added yet. Click '+ Add Project' to showcase academic or personal projects.";
      els.projectsList.appendChild(hint);
      return;
    }

    items.forEach((proj, index) => {
      const card = document.createElement("div");
      card.className = "rb-repeater-item";

      const head = document.createElement("div");
      head.className = "rb-repeater-head";
      const lbl = document.createElement("span");
      lbl.className = "rb-repeater-label";
      lbl.textContent = `Project #${index + 1}`;
      const removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.className = "btn-danger-outline btn-compact";
      removeBtn.textContent = "Remove";
      removeBtn.addEventListener("click", () => {
        rbState.data.projects.splice(index, 1);
        renderProjectsList();
        renderPreview();
      });
      head.appendChild(lbl);
      head.appendChild(removeBtn);

      const grid = document.createElement("div");
      grid.className = "rb-field-grid two-col";
      grid.appendChild(createLabeledField("Project Title", proj.title, (v) => { proj.title = v; }, { placeholder: "e.g., Campus Placement Portal" }));
      grid.appendChild(createLabeledField("Technologies Used", proj.technologies, (v) => { proj.technologies = v; }, { placeholder: "e.g., Python, Flask, SQLite, JS" }));
      grid.appendChild(createLabeledField("Project Description", proj.description, (v) => { proj.description = v; }, { multiline: true, rows: 2, fullSpan: true, placeholder: "Brief overview of what the project solves..." }));
      grid.appendChild(createLabeledField("Project Responsibilities", proj.responsibilities, (v) => { proj.responsibilities = v; }, { multiline: true, rows: 2, fullSpan: true, placeholder: "What did you design, build, or test?" }));
      grid.appendChild(createLabeledField("Project Outcomes", proj.outcomes, (v) => { proj.outcomes = v; }, { multiline: true, rows: 2, fullSpan: true, placeholder: "Results, adoption, or verified achievements (optional)" }));

      card.appendChild(head);
      card.appendChild(grid);
      els.projectsList.appendChild(card);
    });
  }

  function renderExperienceList() {
    els.experienceList.innerHTML = "";
    const items = rbState.data.experience;
    if (!items.length) {
      const hint = document.createElement("p");
      hint.className = "rb-empty-hint";
      hint.textContent = "No experience or internships added. Optional for freshers and students.";
      els.experienceList.appendChild(hint);
      return;
    }

    items.forEach((exp, index) => {
      const card = document.createElement("div");
      card.className = "rb-repeater-item";

      const head = document.createElement("div");
      head.className = "rb-repeater-head";
      const lbl = document.createElement("span");
      lbl.className = "rb-repeater-label";
      lbl.textContent = `Role #${index + 1}`;
      const removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.className = "btn-danger-outline btn-compact";
      removeBtn.textContent = "Remove";
      removeBtn.addEventListener("click", () => {
        rbState.data.experience.splice(index, 1);
        renderExperienceList();
        renderPreview();
      });
      head.appendChild(lbl);
      head.appendChild(removeBtn);

      const grid = document.createElement("div");
      grid.className = "rb-field-grid two-col";
      grid.appendChild(createLabeledField("Entry Type", exp.entryType, (v) => { exp.entryType = v; }, {
        selectOptions: [
          { value: "internship", label: "Internship" },
          { value: "experience", label: "Work Experience" },
        ],
      }));
      grid.appendChild(createLabeledField("Duration", exp.duration, (v) => { exp.duration = v; }, { placeholder: "e.g., May 2025 – Jul 2025" }));
      grid.appendChild(createLabeledField("Organization Name", exp.organization, (v) => { exp.organization = v; }, { placeholder: "e.g., Infosys Springboard" }));
      grid.appendChild(createLabeledField("Job Title / Role", exp.jobTitle, (v) => { exp.jobTitle = v; }, { placeholder: "e.g., Software Developer Intern" }));
      grid.appendChild(createLabeledField("Responsibilities", exp.responsibilities, (v) => { exp.responsibilities = v; }, { multiline: true, rows: 2, fullSpan: true, placeholder: "Key tasks and contributions..." }));
      grid.appendChild(createLabeledField("Achievements", exp.achievements, (v) => { exp.achievements = v; }, { multiline: true, rows: 2, fullSpan: true, placeholder: "Notable deliverables or recognition (optional)" }));

      card.appendChild(head);
      card.appendChild(grid);
      els.experienceList.appendChild(card);
    });
  }

  function renderCertificationsList() {
    els.certificationsList.innerHTML = "";
    const items = rbState.data.certifications;
    if (!items.length) {
      const hint = document.createElement("p");
      hint.className = "rb-empty-hint";
      hint.textContent = "No certifications added yet (optional).";
      els.certificationsList.appendChild(hint);
      return;
    }

    items.forEach((cert, index) => {
      const card = document.createElement("div");
      card.className = "rb-repeater-item";

      const head = document.createElement("div");
      head.className = "rb-repeater-head";
      const lbl = document.createElement("span");
      lbl.className = "rb-repeater-label";
      lbl.textContent = `Certification #${index + 1}`;
      const removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.className = "btn-danger-outline btn-compact";
      removeBtn.textContent = "Remove";
      removeBtn.addEventListener("click", () => {
        rbState.data.certifications.splice(index, 1);
        renderCertificationsList();
        renderPreview();
      });
      head.appendChild(lbl);
      head.appendChild(removeBtn);

      const grid = document.createElement("div");
      grid.className = "rb-field-grid";
      grid.appendChild(createLabeledField("Certificate Name", cert.name, (v) => { cert.name = v; }, { placeholder: "e.g., Python Programming" }));
      grid.appendChild(createLabeledField("Issuing Organization", cert.issuer, (v) => { cert.issuer = v; }, { placeholder: "e.g., Coursera" }));
      grid.appendChild(createLabeledField("Year", cert.year, (v) => { cert.year = v; }, { placeholder: "e.g., 2025" }));

      card.appendChild(head);
      card.appendChild(grid);
      els.certificationsList.appendChild(card);
    });
  }

  function renderAchievementsList() {
    els.achievementsList.innerHTML = "";
    const items = rbState.data.achievements;
    if (!items.length) {
      const hint = document.createElement("p");
      hint.className = "rb-empty-hint";
      hint.textContent = "No achievements added yet (optional).";
      els.achievementsList.appendChild(hint);
      return;
    }

    items.forEach((ach, index) => {
      const card = document.createElement("div");
      card.className = "rb-repeater-item";

      const head = document.createElement("div");
      head.className = "rb-repeater-head";
      const lbl = document.createElement("span");
      lbl.className = "rb-repeater-label";
      lbl.textContent = `Achievement #${index + 1}`;
      const removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.className = "btn-danger-outline btn-compact";
      removeBtn.textContent = "Remove";
      removeBtn.addEventListener("click", () => {
        rbState.data.achievements.splice(index, 1);
        renderAchievementsList();
        renderPreview();
      });
      head.appendChild(lbl);
      head.appendChild(removeBtn);

      const grid = document.createElement("div");
      grid.className = "rb-field-grid two-col";
      grid.appendChild(createLabeledField("Title / Award", ach.title, (v) => { ach.title = v; }, { placeholder: "e.g., Smart India Hackathon Finalist", fullSpan: true }));
      grid.appendChild(createLabeledField("Description", ach.description, (v) => { ach.description = v; }, { multiline: true, rows: 2, fullSpan: true, placeholder: "Brief context or accomplishment details..." }));

      card.appendChild(head);
      card.appendChild(grid);
      els.achievementsList.appendChild(card);
    });
  }

  function resolvePreviewModel() {
    const d = rbState.data;
    const g = rbState.generated;

    const projects = g && Array.isArray(g.projects)
      ? g.projects
      : d.projects
          .filter((p) => p.title || p.description || p.responsibilities || p.outcomes)
          .map((p) => {
            const bullets = [];
            if (p.responsibilities) {
              p.responsibilities.split(/\r?\n/).forEach((line) => {
                const clean = line.replace(/^[\s\-•]+/, "").trim();
                if (clean) bullets.push(clean);
              });
            }
            if (p.outcomes && p.outcomes.trim()) {
              bullets.push(`Outcome: ${p.outcomes.trim()}`);
            }
            return {
              title: p.title,
              summary: p.description,
              technologies: p.technologies,
              bullets,
            };
          });

    const experience = g && Array.isArray(g.experience)
      ? g.experience
      : d.experience
          .filter((e) => e.organization || e.jobTitle || e.responsibilities || e.achievements)
          .map((e) => {
            const bullets = [];
            if (e.responsibilities) {
              e.responsibilities.split(/\r?\n/).forEach((line) => {
                const clean = line.replace(/^[\s\-•]+/, "").trim();
                if (clean) bullets.push(clean);
              });
            }
            if (e.achievements) {
              e.achievements.split(/\r?\n/).forEach((line) => {
                const clean = line.replace(/^[\s\-•]+/, "").trim();
                if (clean) bullets.push(clean);
              });
            }
            return {
              entryType: e.entryType,
              organization: e.organization,
              jobTitle: e.jobTitle,
              duration: e.duration,
              bullets,
            };
          });

    return {
      templateId: d.templateId,
      personal: d.personal,
      objective: (g && g.careerObjective) || d.personal.objective || "",
      education: g && Array.isArray(g.education) ? g.education : d.education,
      skills: g && g.skills ? g.skills : d.skills,
      projects,
      experience,
      certifications: g && Array.isArray(g.certifications) ? g.certifications : d.certifications,
      achievements: g && Array.isArray(g.achievements) ? g.achievements : d.achievements,
      notes: g && Array.isArray(g.improvementNotes) ? g.improvementNotes : [],
    };
  }

  function renderPreview() {
    const model = resolvePreviewModel();
    const sheet = els.previewSheet;
    sheet.className = `rb-paper template-${model.templateId}`;
    sheet.innerHTML = "";

    els.templatePills.forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.rbTemplate === model.templateId);
    });
    els.templateSelect.value = model.templateId;

    const isAiMode = Boolean(rbState.generated);
    els.previewModeBadge.textContent = isAiMode ? "AI-Enhanced Preview" : "Live Draft Preview";
    els.resetGeneratedBtn.classList.toggle("hidden", !isAiMode);

    if (model.notes.length) {
      els.aiNotesList.innerHTML = "";
      model.notes.forEach((note) => {
        const li = document.createElement("li");
        li.textContent = note;
        els.aiNotesList.appendChild(li);
      });
      els.aiNotesBox.classList.remove("hidden");
    } else {
      els.aiNotesBox.classList.add("hidden");
    }

    // Header
    const header = document.createElement("header");
    header.className = "rb-paper-header";

    const nameEl = document.createElement("h2");
    nameEl.className = "rb-paper-name";
    nameEl.textContent = model.personal.fullName.trim() || "Your Full Name";
    header.appendChild(nameEl);

    const contactItems = [model.personal.email, model.personal.phone, model.personal.location]
      .map((s) => (s || "").trim())
      .filter(Boolean);
    if (contactItems.length) {
      const contactRow = document.createElement("div");
      contactRow.className = "rb-paper-contact";
      contactItems.forEach((item) => {
        const span = document.createElement("span");
        span.textContent = item;
        contactRow.appendChild(span);
      });
      header.appendChild(contactRow);
    }

    const linkPairs = [
      ["LinkedIn", model.personal.linkedin],
      ["GitHub", model.personal.github],
      ["Portfolio", model.personal.portfolio],
    ].filter(([, url]) => isSafeHttpUrl((url || "").trim()));

    if (linkPairs.length) {
      const linksRow = document.createElement("div");
      linksRow.className = "rb-paper-links";
      linkPairs.forEach(([label, url]) => {
        const a = document.createElement("a");
        a.href = url.trim();
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        a.textContent = `${label}: ${url.trim()}`;
        linksRow.appendChild(a);
      });
      header.appendChild(linksRow);
    }

    sheet.appendChild(header);

    const makeSection = (title) => {
      const sec = document.createElement("section");
      sec.className = "rb-paper-section";
      const h3 = document.createElement("h3");
      h3.className = "rb-paper-section-title";
      h3.textContent = title;
      sec.appendChild(h3);
      return sec;
    };

    const renderObjectiveSec = () => {
      if (!model.objective.trim()) return;
      const sec = makeSection("Career Objective");
      const p = document.createElement("p");
      p.style.margin = "0";
      p.textContent = model.objective.trim();
      sec.appendChild(p);
      sheet.appendChild(sec);
    };

    const renderSkillsSec = () => {
      const populated = SKILL_GROUPS.filter((g) => (model.skills[g.key] || []).length > 0);
      if (!populated.length) return;
      const sec = makeSection("Skills");
      populated.forEach((g) => {
        const row = document.createElement("div");
        row.style.marginBottom = "3px";
        const strong = document.createElement("strong");
        strong.textContent = `${g.label}: `;
        const span = document.createElement("span");
        span.textContent = (model.skills[g.key] || []).join(", ");
        row.appendChild(strong);
        row.appendChild(span);
        sec.appendChild(row);
      });
      sheet.appendChild(sec);
    };

    const renderExperienceSec = () => {
      if (!model.experience.length) return;
      const sec = makeSection("Experience & Internships");
      model.experience.forEach((exp) => {
        const entry = document.createElement("div");
        entry.className = "rb-paper-entry";
        const head = document.createElement("div");
        head.className = "rb-paper-entry-head";
        const title = document.createElement("span");
        title.className = "rb-paper-entry-title";
        const baseTitle = [exp.jobTitle, exp.organization].filter(Boolean).join(" — ") || "Role";
        title.textContent = exp.entryType === "internship" ? `${baseTitle} (Internship)` : baseTitle;
        const meta = document.createElement("span");
        meta.className = "rb-paper-entry-meta";
        meta.textContent = exp.duration || "";
        head.appendChild(title);
        head.appendChild(meta);
        entry.appendChild(head);

        if (exp.bullets && exp.bullets.length) {
          const ul = document.createElement("ul");
          ul.className = "rb-paper-bullets";
          exp.bullets.forEach((b) => {
            const li = document.createElement("li");
            li.textContent = b;
            ul.appendChild(li);
          });
          entry.appendChild(ul);
        }
        sec.appendChild(entry);
      });
      sheet.appendChild(sec);
    };

    const renderProjectsSec = () => {
      if (!model.projects.length) return;
      const sec = makeSection("Projects");
      model.projects.forEach((proj) => {
        const entry = document.createElement("div");
        entry.className = "rb-paper-entry";
        const title = document.createElement("div");
        title.className = "rb-paper-entry-title";
        title.textContent = proj.title || "Project";
        entry.appendChild(title);

        if (proj.technologies) {
          const tech = document.createElement("div");
          tech.className = "rb-paper-entry-meta rb-paper-tech-line";
          tech.textContent = `Technologies: ${proj.technologies}`;
          entry.appendChild(tech);
        }
        if (proj.summary) {
          const summary = document.createElement("div");
          summary.textContent = proj.summary;
          entry.appendChild(summary);
        }
        if (proj.bullets && proj.bullets.length) {
          const ul = document.createElement("ul");
          ul.className = "rb-paper-bullets";
          proj.bullets.forEach((b) => {
            const li = document.createElement("li");
            li.textContent = b;
            ul.appendChild(li);
          });
          entry.appendChild(ul);
        }
        sec.appendChild(entry);
      });
      sheet.appendChild(sec);
    };

    const renderEducationSec = () => {
      const validEdu = model.education.filter((e) => e.degree || e.institution || e.university || e.graduationYear || e.score);
      if (!validEdu.length) return;
      const sec = makeSection("Education");
      validEdu.forEach((edu) => {
        const entry = document.createElement("div");
        entry.className = "rb-paper-entry";
        const head = document.createElement("div");
        head.className = "rb-paper-entry-head";
        const title = document.createElement("span");
        title.className = "rb-paper-entry-title";
        title.textContent = [edu.degree, edu.institution].filter(Boolean).join(" — ") || "Education";
        const meta = document.createElement("span");
        meta.className = "rb-paper-entry-meta";
        meta.textContent = [edu.graduationYear, edu.score].filter(Boolean).join(" · ");
        head.appendChild(title);
        head.appendChild(meta);
        entry.appendChild(head);
        if (edu.university) {
          const uni = document.createElement("div");
          uni.className = "rb-paper-entry-meta";
          uni.textContent = edu.university;
          entry.appendChild(uni);
        }
        sec.appendChild(entry);
      });
      sheet.appendChild(sec);
    };

    const renderCertificationsSec = () => {
      const valid = model.certifications.filter((c) => c.name || c.issuer || c.year);
      if (!valid.length) return;
      const sec = makeSection("Certifications");
      const ul = document.createElement("ul");
      ul.className = "rb-paper-bullets";
      valid.forEach((c) => {
        const li = document.createElement("li");
        li.textContent = [c.name, c.issuer, c.year].filter(Boolean).join(" — ");
        ul.appendChild(li);
      });
      sec.appendChild(ul);
      sheet.appendChild(sec);
    };

    const renderAchievementsSec = () => {
      const valid = model.achievements.filter((a) => a.title || a.description);
      if (!valid.length) return;
      const sec = makeSection("Achievements");
      const ul = document.createElement("ul");
      ul.className = "rb-paper-bullets";
      valid.forEach((a) => {
        const li = document.createElement("li");
        if (a.title && a.description) {
          const strong = document.createElement("strong");
          strong.textContent = `${a.title}: `;
          li.appendChild(strong);
          li.appendChild(document.createTextNode(a.description));
        } else {
          li.textContent = a.title || a.description;
        }
        ul.appendChild(li);
      });
      sec.appendChild(ul);
      sheet.appendChild(sec);
    };

    if (model.templateId === "technical-resume") {
      renderObjectiveSec();
      renderSkillsSec();
      renderProjectsSec();
      renderExperienceSec();
      renderEducationSec();
      renderCertificationsSec();
      renderAchievementsSec();
    } else if (model.templateId === "minimal-clean") {
      renderObjectiveSec();
      renderEducationSec();
      renderExperienceSec();
      renderProjectsSec();
      renderSkillsSec();
      renderCertificationsSec();
      renderAchievementsSec();
    } else {
      renderObjectiveSec();
      renderExperienceSec();
      renderProjectsSec();
      renderEducationSec();
      renderSkillsSec();
      renderCertificationsSec();
      renderAchievementsSec();
    }
  }

  function syncFormInputsFromState() {
    const d = rbState.data;
    els.titleInput.value = d.title || "";
    els.typeSelect.value = d.resumeType || "fresher";
    els.templateSelect.value = d.templateId || "modern-professional";
    els.fullNameInput.value = d.personal.fullName || "";
    els.emailInput.value = d.personal.email || "";
    els.phoneInput.value = d.personal.phone || "";
    els.locationInput.value = d.personal.location || "";
    els.linkedinInput.value = d.personal.linkedin || "";
    els.githubInput.value = d.personal.github || "";
    els.portfolioInput.value = d.personal.portfolio || "";
    els.objectiveInput.value = d.personal.objective || "";

    els.saveBtn.textContent = rbState.activeResumeId ? "Update Resume" : "Save Resume";
    els.deleteBtn.classList.toggle("hidden", !rbState.activeResumeId);

    renderEducationList();
    renderSkillsSection();
    renderProjectsList();
    renderExperienceList();
    renderCertificationsList();
    renderAchievementsList();
    renderPreview();
  }

  function renderSavedResumesDropdown() {
    const currentVal = rbState.activeResumeId ? String(rbState.activeResumeId) : "";
    els.savedSelect.innerHTML = "";
    const defaultOpt = document.createElement("option");
    defaultOpt.value = "";
    defaultOpt.textContent = "Unsaved Draft";
    els.savedSelect.appendChild(defaultOpt);

    rbState.savedResumes.forEach((r) => {
      const opt = document.createElement("option");
      opt.value = String(r.id);
      opt.textContent = r.title;
      els.savedSelect.appendChild(opt);
    });
    els.savedSelect.value = currentVal;
  }

  async function fetchSavedResumes() {
    try {
      const res = await fetch("/api/resumes");
      if (!res.ok) return;
      const payload = await res.json();
      rbState.savedResumes = Array.isArray(payload.resumes) ? payload.resumes : [];
      renderSavedResumesDropdown();
    } catch {
      // Non-fatal background fetch
    }
  }

  async function loadSavedResume(resumeId) {
    hideBanner();
    try {
      const res = await fetch(`/api/resumes/${resumeId}`);
      const payload = await res.json().catch(() => ({}));
      if (!res.ok || !payload.resume) {
        throw new Error(payload.error || "Unable to load saved resume.");
      }
      rbState.activeResumeId = payload.resume.id;
      rbState.data = { ...createEmptyResumeState(), ...(payload.resume.data || {}) };
      rbState.generated = payload.resume.generated || null;
      syncFormInputsFromState();
      renderSavedResumesDropdown();
      showBanner(`Loaded "${payload.resume.title}".`, "success");
    } catch (err) {
      showBanner(err.message || "Failed to load resume.", "error");
    }
  }

  async function saveResumeRecord(silentSuccess = false) {
    const errMsg = validateClientForm();
    if (errMsg) {
      showBanner(errMsg, "error");
      return null;
    }

    const body = { ...rbState.data, generated: rbState.generated };
    const isUpdate = Boolean(rbState.activeResumeId);
    const url = isUpdate ? `/api/resumes/${rbState.activeResumeId}` : "/api/resumes";
    const method = isUpdate ? "PUT" : "POST";

    setBusy(true, isUpdate ? "Updating..." : "Saving...");
    try {
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok || !payload.resume) {
        throw new Error(payload.error || "Unable to save resume.");
      }
      rbState.activeResumeId = payload.resume.id;
      rbState.data = { ...createEmptyResumeState(), ...(payload.resume.data || {}) };
      rbState.generated = payload.resume.generated || null;
      await fetchSavedResumes();
      syncFormInputsFromState();
      if (!silentSuccess) {
        showBanner(isUpdate ? "Resume updated in SQLite." : "Resume saved to SQLite.", "success");
      }
      return payload.resume;
    } catch (err) {
      showBanner(err.message || "Failed to save resume.", "error");
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function deleteActiveResume() {
    if (!rbState.activeResumeId) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/resumes/${rbState.activeResumeId}`, { method: "DELETE" });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(payload.error || "Unable to delete resume.");
      }
      rbState.activeResumeId = null;
      rbState.data = createEmptyResumeState();
      rbState.generated = null;
      await fetchSavedResumes();
      syncFormInputsFromState();
      showBanner("Saved resume deleted.", "success");
    } catch (err) {
      showBanner(err.message || "Failed to delete resume.", "error");
    } finally {
      setBusy(false);
    }
  }

  async function runAiGeneration(section = "all") {
    if (rbState.isBusy) return;
    const errMsg = validateClientForm();
    if (errMsg) {
      showBanner(errMsg, "error");
      return;
    }

    hideBanner();
    setBusy(true, section === "all" ? "Generating with AI..." : "Regenerating...");
    try {
      const res = await fetch("/api/resumes/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...rbState.data,
          section,
          generated: rbState.generated,
        }),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok || !payload.generated) {
        throw new Error(payload.error || "AI resume generation failed.");
      }

      rbState.generated = payload.generated;
      if (payload.generated.careerObjective) {
        rbState.data.personal.objective = payload.generated.careerObjective;
        els.objectiveInput.value = payload.generated.careerObjective;
      }
      renderPreview();

      if (rbState.activeResumeId) {
        await fetch(`/api/resumes/${rbState.activeResumeId}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...rbState.data, generated: rbState.generated }),
        }).catch(() => {});
      }

      showBanner(
        section === "all"
          ? `AI resume generated using ${payload.model}. Review the live preview or download PDF.`
          : `Updated ${section} section with AI.`,
        "success",
      );
    } catch (err) {
      showBanner(err.message || "Unable to generate AI resume content.", "error");
    } finally {
      setBusy(false);
    }
  }

  async function downloadPdf() {
    if (rbState.isBusy) return;
    const errMsg = validateClientForm();
    if (errMsg) {
      showBanner(errMsg, "error");
      return;
    }

    hideBanner();
    setBusy(true);
    try {
      const res = await fetch("/api/resumes/pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...rbState.data, generated: rbState.generated }),
      });
      if (!res.ok) {
        const errPayload = await res.json().catch(() => ({}));
        throw new Error(errPayload.error || "Failed to generate PDF.");
      }

      const blob = await res.blob();
      const safeName = (rbState.data.personal.fullName || "JobNova_Resume").replace(/[^A-Za-z0-9_-]+/g, "_");
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${safeName}_Resume.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showBanner("Formatted PDF resume downloaded.", "success");
    } catch (err) {
      showBanner(err.message || "PDF export failed.", "error");
    } finally {
      setBusy(false);
    }
  }

  function bindResumeEvents() {
    els.bannerDismissBtn.addEventListener("click", hideBanner);

    els.titleInput.addEventListener("input", (e) => {
      rbState.data.title = e.target.value;
    });
    els.typeSelect.addEventListener("change", (e) => {
      rbState.data.resumeType = e.target.value;
      renderPreview();
    });
    els.templateSelect.addEventListener("change", (e) => {
      rbState.data.templateId = e.target.value;
      renderPreview();
    });
    els.templatePills.forEach((btn) => {
      btn.addEventListener("click", () => {
        rbState.data.templateId = btn.dataset.rbTemplate || "modern-professional";
        renderPreview();
      });
    });

    const personalBindings = [
      [els.fullNameInput, "fullName"],
      [els.emailInput, "email"],
      [els.phoneInput, "phone"],
      [els.locationInput, "location"],
      [els.linkedinInput, "linkedin"],
      [els.githubInput, "github"],
      [els.portfolioInput, "portfolio"],
      [els.objectiveInput, "objective"],
    ];
    personalBindings.forEach(([inputEl, key]) => {
      inputEl.addEventListener("input", (e) => {
        rbState.data.personal[key] = e.target.value;
        renderPreview();
      });
    });

    els.addEducationBtn.addEventListener("click", () => {
      rbState.data.education.push({ degree: "", institution: "", university: "", graduationYear: "", score: "" });
      renderEducationList();
      renderPreview();
    });

    els.addProjectBtn.addEventListener("click", () => {
      rbState.data.projects.push({ title: "", description: "", technologies: "", responsibilities: "", outcomes: "" });
      renderProjectsList();
      renderPreview();
    });

    els.addExperienceBtn.addEventListener("click", () => {
      rbState.data.experience.push({ entryType: "internship", organization: "", jobTitle: "", duration: "", responsibilities: "", achievements: "" });
      renderExperienceList();
      renderPreview();
    });

    els.addCertBtn.addEventListener("click", () => {
      rbState.data.certifications.push({ name: "", issuer: "", year: "" });
      renderCertificationsList();
      renderPreview();
    });

    els.addAchievementBtn.addEventListener("click", () => {
      rbState.data.achievements.push({ title: "", description: "" });
      renderAchievementsList();
      renderPreview();
    });

    els.savedSelect.addEventListener("change", (e) => {
      const val = e.target.value;
      if (!val) {
        rbState.activeResumeId = null;
        rbState.data = createEmptyResumeState();
        rbState.generated = null;
        syncFormInputsFromState();
        hideBanner();
      } else {
        loadSavedResume(Number(val));
      }
    });

    els.newBtn.addEventListener("click", () => {
      rbState.activeResumeId = null;
      rbState.data = createEmptyResumeState();
      rbState.generated = null;
      syncFormInputsFromState();
      renderSavedResumesDropdown();
      hideBanner();
    });

    els.saveBtn.addEventListener("click", () => saveResumeRecord(false));
    els.deleteBtn.addEventListener("click", () => {
      if (!rbState.activeResumeId) return;
      const title = rbState.data.title || rbState.data.personal.fullName || "this resume";
      if (typeof rbState.confirmOpener === "function") {
        rbState.confirmOpener(
          "Delete Saved Resume",
          `Delete "${title}" permanently from SQLite? This action cannot be undone.`,
          "Delete",
          deleteActiveResume,
        );
      }
    });

    els.generateBtn.addEventListener("click", () => runAiGeneration("all"));
    els.regenObjectiveBtn.addEventListener("click", () => runAiGeneration("objective"));
    els.regenSkillsBtn.addEventListener("click", () => runAiGeneration("skills"));
    els.regenProjectsBtn.addEventListener("click", () => runAiGeneration("projects"));
    els.regenExperienceBtn.addEventListener("click", () => runAiGeneration("experience"));

    els.resetGeneratedBtn.addEventListener("click", () => {
      rbState.generated = null;
      renderPreview();
      showBanner("Switched preview back to your unedited draft.", "info");
    });

    els.downloadPdfBtn.addEventListener("click", downloadPdf);
  }

  window.JobNovaResumeBuilder = {
    init(confirmOpener) {
      rbState.confirmOpener = confirmOpener;
      bindResumeEvents();
      syncFormInputsFromState();
      window.addEventListener("jobnova:auth-changed", (event) => {
        if (event.detail && event.detail.authenticated) {
          fetchSavedResumes();
        } else {
          resetDraft();
          rbState.savedList = [];
          els.savedSelect.innerHTML = '<option value="">No saved resumes yet</option>';
        }
      });
      if (window.JobNovaAuth && window.JobNovaAuth.isAuthenticated()) {
        fetchSavedResumes();
      }
    },
    onOpen() {
      fetchSavedResumes();
      renderPreview();
    },
  };
})();
