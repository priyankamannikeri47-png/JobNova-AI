"""Multi-page formatted PDF generator for JobNova AI Resumes using ReportLab."""

from __future__ import annotations

from io import BytesIO
from typing import Any
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_LEFT
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import HRFlowable, KeepTogether, Paragraph, SimpleDocTemplate, Spacer

SKILL_LABELS = (
    ("programmingLanguages", "Programming Languages"),
    ("technicalSkills", "Technical Skills"),
    ("devTools", "Development Tools"),
    ("databases", "Databases"),
    ("softSkills", "Soft Skills"),
)


def _safe_text(val: Any) -> str:
    return escape(str(val or "").strip())


def _resolve_render_data(resume_data: dict[str, Any], generated: dict[str, Any] | None) -> dict[str, Any]:
    """Merge base user data with AI-generated content when present."""
    gen = generated or {}
    personal = resume_data.get("personal", {})

    objective = (gen.get("careerObjective") or personal.get("objective") or "").strip()
    education = gen.get("education") if gen.get("education") is not None else resume_data.get("education", [])
    skills = gen.get("skills") if gen.get("skills") is not None else resume_data.get("skills", {})

    raw_projects = resume_data.get("projects", [])
    if gen.get("projects"):
        projects = gen["projects"]
    else:
        projects = []
        for p in raw_projects:
            bullets = []
            if p.get("responsibilities"):
                bullets.extend([line.strip(" -•") for line in p["responsibilities"].splitlines() if line.strip()])
            if p.get("outcomes"):
                bullets.append(f"Outcome: {p['outcomes'].strip()}")
            projects.append({
                "title": p.get("title", ""),
                "summary": p.get("description", ""),
                "technologies": p.get("technologies", ""),
                "bullets": bullets,
            })

    raw_exp = resume_data.get("experience", [])
    if gen.get("experience"):
        experience = gen["experience"]
    else:
        experience = []
        for e in raw_exp:
            bullets = []
            if e.get("responsibilities"):
                bullets.extend([line.strip(" -•") for line in e["responsibilities"].splitlines() if line.strip()])
            if e.get("achievements"):
                bullets.extend([line.strip(" -•") for line in e["achievements"].splitlines() if line.strip()])
            experience.append({
                "entryType": e.get("entryType", "experience"),
                "organization": e.get("organization", ""),
                "jobTitle": e.get("jobTitle", ""),
                "duration": e.get("duration", ""),
                "bullets": bullets,
            })

    certifications = (
        gen.get("certifications")
        if gen.get("certifications") is not None
        else resume_data.get("certifications", [])
    )
    achievements = (
        gen.get("achievements")
        if gen.get("achievements") is not None
        else resume_data.get("achievements", [])
    )

    return {
        "templateId": resume_data.get("templateId", "modern-professional"),
        "personal": personal,
        "objective": objective,
        "education": education,
        "skills": skills,
        "projects": projects,
        "experience": experience,
        "certifications": certifications,
        "achievements": achievements,
    }


def build_resume_pdf(resume_data: dict[str, Any], generated: dict[str, Any] | None = None) -> bytes:
    """Render a multi-page formatted PDF resume matching the selected template."""
    data = _resolve_render_data(resume_data, generated)
    template_id = data["templateId"]
    personal = data["personal"]

    buffer = BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=letter,
        leftMargin=0.6 * inch,
        rightMargin=0.6 * inch,
        topMargin=0.55 * inch,
        bottomMargin=0.55 * inch,
        title=f"{personal.get('fullName', 'Resume')} - Resume",
        author="JobNova AI",
    )

    base_styles = getSampleStyleSheet()

    if template_id == "minimal-clean":
        primary_color = colors.HexColor("#111827")
        accent_color = colors.HexColor("#374151")
        rule_color = colors.HexColor("#D1D5DB")
        header_align = TA_CENTER
        title_font = "Times-Bold"
        body_font = "Times-Roman"
        bold_font = "Times-Bold"
    elif template_id == "technical-resume":
        primary_color = colors.HexColor("#0F172A")
        accent_color = colors.HexColor("#0369A1")
        rule_color = colors.HexColor("#0284C7")
        header_align = TA_LEFT
        title_font = "Helvetica-Bold"
        body_font = "Helvetica"
        bold_font = "Helvetica-Bold"
    else:  # modern-professional
        primary_color = colors.HexColor("#0F172A")
        accent_color = colors.HexColor("#1D4ED8")
        rule_color = colors.HexColor("#BFDBFE")
        header_align = TA_LEFT
        title_font = "Helvetica-Bold"
        body_font = "Helvetica"
        bold_font = "Helvetica-Bold"

    name_style = ParagraphStyle(
        "ResumeName",
        parent=base_styles["Normal"],
        fontName=title_font,
        fontSize=20,
        leading=24,
        textColor=primary_color,
        alignment=header_align,
        spaceAfter=4,
    )
    contact_style = ParagraphStyle(
        "ResumeContact",
        parent=base_styles["Normal"],
        fontName=body_font,
        fontSize=9.5,
        leading=13,
        textColor=colors.HexColor("#475569"),
        alignment=header_align,
        spaceAfter=8,
    )
    section_heading_style = ParagraphStyle(
        "SectionHeading",
        parent=base_styles["Normal"],
        fontName=bold_font,
        fontSize=11,
        leading=14,
        textColor=accent_color,
        spaceBefore=10,
        spaceAfter=3,
    )
    item_title_style = ParagraphStyle(
        "ItemTitle",
        parent=base_styles["Normal"],
        fontName=bold_font,
        fontSize=10,
        leading=13.5,
        textColor=primary_color,
        spaceAfter=1,
    )
    item_meta_style = ParagraphStyle(
        "ItemMeta",
        parent=base_styles["Normal"],
        fontName=body_font,
        fontSize=9.2,
        leading=12.5,
        textColor=colors.HexColor("#475569"),
        spaceAfter=3,
    )
    body_style = ParagraphStyle(
        "ResumeBody",
        parent=base_styles["Normal"],
        fontName=body_font,
        fontSize=9.6,
        leading=13.8,
        textColor=colors.HexColor("#1E293B"),
        spaceAfter=3,
    )
    bullet_style = ParagraphStyle(
        "ResumeBullet",
        parent=body_style,
        leftIndent=14,
        firstLineIndent=-8,
        spaceAfter=2,
    )

    story: list[Any] = []

    # Header
    story.append(Paragraph(_safe_text(personal.get("fullName", "")), name_style))
    contact_parts = [
        personal.get("email", ""),
        personal.get("phone", ""),
        personal.get("location", ""),
    ]
    links = [personal.get("linkedin", ""), personal.get("github", ""), personal.get("portfolio", "")]
    contact_line = "  |  ".join(_safe_text(p) for p in contact_parts if p)
    links_line = "  |  ".join(_safe_text(u) for u in links if u)

    if contact_line:
        story.append(Paragraph(contact_line, contact_style))
    if links_line:
        story.append(Paragraph(links_line, contact_style))

    story.append(HRFlowable(width="100%", thickness=1.2, color=accent_color, spaceBefore=2, spaceAfter=6))

    def add_section_header(title: str) -> None:
        heading_text = title.upper() if template_id != "minimal-clean" else title
        story.append(Paragraph(_safe_text(heading_text), section_heading_style))
        story.append(HRFlowable(width="100%", thickness=0.6, color=rule_color, spaceBefore=0, spaceAfter=5))

    def render_objective() -> None:
        if not data["objective"]:
            return
        add_section_header("Career Objective")
        story.append(Paragraph(_safe_text(data["objective"]), body_style))

    def render_skills() -> None:
        skills_map = data["skills"] or {}
        populated = [(label, skills_map.get(key) or []) for key, label in SKILL_LABELS if skills_map.get(key)]
        if not populated:
            return
        add_section_header("Skills")
        for label, items in populated:
            joined = ", ".join(_safe_text(s) for s in items)
            story.append(Paragraph(f"<b>{_safe_text(label)}:</b> {joined}", body_style))

    def render_experience() -> None:
        exp_list = data["experience"] or []
        if not exp_list:
            return
        add_section_header("Experience & Internships")
        for exp in exp_list:
            block: list[Any] = []
            title_parts = [exp.get("jobTitle", ""), exp.get("organization", "")]
            header_line = " — ".join(_safe_text(p) for p in title_parts if p)
            if exp.get("entryType") == "internship" and header_line:
                header_line = f"{header_line} (Internship)"
            if header_line:
                block.append(Paragraph(header_line, item_title_style))
            if exp.get("duration"):
                block.append(Paragraph(_safe_text(exp["duration"]), item_meta_style))
            for b in exp.get("bullets") or []:
                block.append(Paragraph(f"• {_safe_text(b)}", bullet_style))
            block.append(Spacer(1, 4))
            story.append(KeepTogether(block))

    def render_projects() -> None:
        proj_list = data["projects"] or []
        if not proj_list:
            return
        add_section_header("Projects")
        for proj in proj_list:
            block: list[Any] = []
            if proj.get("title"):
                block.append(Paragraph(_safe_text(proj["title"]), item_title_style))
            if proj.get("technologies"):
                block.append(Paragraph(f"<i>Technologies:</i> {_safe_text(proj['technologies'])}", item_meta_style))
            if proj.get("summary"):
                block.append(Paragraph(_safe_text(proj["summary"]), body_style))
            for b in proj.get("bullets") or []:
                block.append(Paragraph(f"• {_safe_text(b)}", bullet_style))
            block.append(Spacer(1, 4))
            story.append(KeepTogether(block))

    def render_education() -> None:
        edu_list = data["education"] or []
        if not edu_list:
            return
        add_section_header("Education")
        for edu in edu_list:
            block: list[Any] = []
            headline_parts = [edu.get("degree", ""), edu.get("institution", "")]
            headline = " — ".join(_safe_text(p) for p in headline_parts if p)
            if headline:
                block.append(Paragraph(headline, item_title_style))
            sub_parts = [
                edu.get("university", ""),
                f"Graduation: {edu['graduationYear']}" if edu.get("graduationYear") else "",
                f"Score: {edu['score']}" if edu.get("score") else "",
            ]
            subline = "  |  ".join(_safe_text(p) for p in sub_parts if p)
            if subline:
                block.append(Paragraph(subline, item_meta_style))
            block.append(Spacer(1, 3))
            story.append(KeepTogether(block))

    def render_certifications() -> None:
        certs = data["certifications"] or []
        if not certs:
            return
        add_section_header("Certifications")
        for c in certs:
            parts = [c.get("name", ""), c.get("issuer", ""), c.get("year", "")]
            line = " — ".join(_safe_text(p) for p in parts if p)
            if line:
                story.append(Paragraph(f"• {line}", bullet_style))

    def render_achievements() -> None:
        ach = data["achievements"] or []
        if not ach:
            return
        add_section_header("Achievements")
        for a in ach:
            title_txt = _safe_text(a.get("title", ""))
            desc_txt = _safe_text(a.get("description", ""))
            if title_txt and desc_txt:
                story.append(Paragraph(f"• <b>{title_txt}:</b> {desc_txt}", bullet_style))
            elif title_txt or desc_txt:
                story.append(Paragraph(f"• {title_txt or desc_txt}", bullet_style))

    # Template-specific section ordering
    if template_id == "technical-resume":
        render_objective()
        render_skills()
        render_projects()
        render_experience()
        render_education()
        render_certifications()
        render_achievements()
    elif template_id == "minimal-clean":
        render_objective()
        render_education()
        render_experience()
        render_projects()
        render_skills()
        render_certifications()
        render_achievements()
    else:  # modern-professional
        render_objective()
        render_experience()
        render_projects()
        render_education()
        render_skills()
        render_certifications()
        render_achievements()

    doc.build(story)
    return buffer.getvalue()


def build_cover_letter_pdf(data: dict[str, Any], letter_text: str) -> bytes:
    """Render a cleanly formatted professional business cover letter PDF using ReportLab."""
    buffer = BytesIO()
    applicant_name = str(data.get("applicantName") or "Applicant").strip()
    job_position = str(data.get("jobPosition") or "").strip()

    doc = SimpleDocTemplate(
        buffer,
        pagesize=letter,
        leftMargin=0.8 * inch,
        rightMargin=0.8 * inch,
        topMargin=0.75 * inch,
        bottomMargin=0.75 * inch,
        title=f"{applicant_name} - Cover Letter" + (f" ({job_position})" if job_position else ""),
        author="JobNova AI",
    )

    base = getSampleStyleSheet()
    name_style = ParagraphStyle(
        "CLName",
        parent=base["Normal"],
        fontName="Helvetica-Bold",
        fontSize=18,
        leading=22,
        textColor=colors.HexColor("#0F172A"),
        spaceAfter=3,
    )
    contact_style = ParagraphStyle(
        "CLContact",
        parent=base["Normal"],
        fontName="Helvetica",
        fontSize=9.5,
        leading=13,
        textColor=colors.HexColor("#475569"),
        spaceAfter=10,
    )
    body_style = ParagraphStyle(
        "CLBody",
        parent=base["Normal"],
        fontName="Helvetica",
        fontSize=10.5,
        leading=15.5,
        textColor=colors.HexColor("#1E293B"),
        spaceAfter=10,
    )
    subject_style = ParagraphStyle(
        "CLSubject",
        parent=body_style,
        fontName="Helvetica-Bold",
        textColor=colors.HexColor("#1D4ED8"),
        spaceAfter=10,
    )

    story: list[Any] = []
    story.append(Paragraph(_safe_text(applicant_name), name_style))
    contact_parts = [
        str(data.get("applicantEmail") or "").strip(),
        str(data.get("applicantPhone") or "").strip(),
        str(data.get("applicantLocation") or "").strip(),
    ]
    contact_line = "  |  ".join(_safe_text(p) for p in contact_parts if p)
    if contact_line:
        story.append(Paragraph(contact_line, contact_style))
    story.append(HRFlowable(width="100%", thickness=1.2, color=colors.HexColor("#1D4ED8"), spaceAfter=14))

    raw_blocks = [b.strip() for b in str(letter_text or "").replace("\r\n", "\n").split("\n\n") if b.strip()]
    # Skip leading duplicate applicant/contact block if user pasted the full text starting with name
    if raw_blocks and applicant_name and raw_blocks[0].splitlines()[0].strip().lower() == applicant_name.lower():
        raw_blocks = raw_blocks[1:]

    for block in raw_blocks:
        lines_escaped = "<br/>".join(_safe_text(line.strip()) for line in block.splitlines() if line.strip())
        if not lines_escaped:
            continue
        if block.lower().startswith("re:"):
            story.append(Paragraph(lines_escaped, subject_style))
        else:
            story.append(Paragraph(lines_escaped, body_style))

    doc.build(story)
    return buffer.getvalue()

