from io import BytesIO
import re
from typing import Any
from xml.sax.saxutils import escape

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.shared import Inches, Pt, RGBColor
from reportlab.lib import colors
from reportlab.lib.pagesizes import LETTER
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import HRFlowable, Paragraph, SimpleDocTemplate, Spacer

from app.models.generated_resume import GeneratedResume

NAVY = colors.HexColor("#0F172A")
SLATE_700 = colors.HexColor("#334155")
SLATE_500 = colors.HexColor("#64748B")
RULE_COLOR = colors.HexColor("#CBD5E1")

DOCX_NAVY = RGBColor(0x0F, 0x17, 0x2A)
DOCX_BODY = RGBColor(0x33, 0x41, 0x55)
DOCX_MUTED = RGBColor(0x64, 0x74, 0x8B)


def build_safe_generated_resume_filename(record: GeneratedResume, extension: str) -> str:
    """Build a safe attachment filename without path traversal characters."""
    ext = "docx" if extension.lower() == "docx" else "pdf"
    slug_source = record.job_title or record.version_label or "tailored-resume"
    slug = re.sub(r"[^a-zA-Z0-9]+", "-", slug_source).strip("-").lower()[:40] or "tailored-resume"
    return f"resumeai-ats-{record.id}-{slug}.{ext}"


def _safe(value: object) -> str:
    return escape(str(value or "").strip())


def generate_ats_resume_pdf(record: GeneratedResume) -> bytes:
    """Render an ATS-friendly single-column PDF resume from a GeneratedResume record."""
    structured: dict[str, Any] = dict(record.structured_content or {})
    contact: dict[str, Any] = dict(structured.get("contact") or {})

    buffer = BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=LETTER,
        leftMargin=0.65 * inch,
        rightMargin=0.65 * inch,
        topMargin=0.55 * inch,
        bottomMargin=0.55 * inch,
        title=f"{contact.get('name') or 'Candidate'} - {record.job_title}",
        author="ResumeAI",
    )

    styles = getSampleStyleSheet()
    name_style = ParagraphStyle(
        "ATSName",
        parent=styles["Heading1"],
        fontName="Helvetica-Bold",
        fontSize=18,
        leading=22,
        textColor=NAVY,
        spaceAfter=2,
    )
    contact_style = ParagraphStyle(
        "ATSContact",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=9.2,
        leading=13,
        textColor=SLATE_500,
        spaceAfter=8,
    )
    section_style = ParagraphStyle(
        "ATSSection",
        parent=styles["Heading2"],
        fontName="Helvetica-Bold",
        fontSize=11,
        leading=14,
        textColor=NAVY,
        spaceBefore=10,
        spaceAfter=3,
    )
    entry_header_style = ParagraphStyle(
        "ATSEntryHeader",
        parent=styles["Normal"],
        fontName="Helvetica-Bold",
        fontSize=10,
        leading=13.5,
        textColor=NAVY,
        spaceBefore=4,
        spaceAfter=2,
    )
    entry_meta_style = ParagraphStyle(
        "ATSEntryMeta",
        parent=styles["Normal"],
        fontName="Helvetica-Oblique",
        fontSize=9.2,
        leading=12.5,
        textColor=SLATE_500,
        spaceAfter=3,
    )
    body_style = ParagraphStyle(
        "ATSBody",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=9.8,
        leading=13.8,
        textColor=SLATE_700,
        spaceAfter=4,
    )
    bullet_style = ParagraphStyle(
        "ATSBullet",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=9.6,
        leading=13.5,
        textColor=SLATE_700,
        leftIndent=14,
        firstLineIndent=-10,
        spaceAfter=2.5,
    )

    story: list = []

    candidate_name = str(contact.get("name") or "").strip() or "Candidate Resume"
    story.append(Paragraph(_safe(candidate_name), name_style))

    contact_parts = [
        str(contact.get("email") or "").strip(),
        str(contact.get("phone") or "").strip(),
        str(contact.get("location") or "").strip(),
        *[str(link).strip() for link in (contact.get("links") or []) if str(link).strip()],
    ]
    contact_line = "  |  ".join(part for part in contact_parts if part)
    if contact_line:
        story.append(Paragraph(_safe(contact_line), contact_style))
    story.append(HRFlowable(width="100%", thickness=0.9, color=RULE_COLOR, spaceAfter=6))

    summary = str(structured.get("summary") or "").strip()
    if summary:
        story.append(Paragraph("PROFESSIONAL SUMMARY", section_style))
        story.append(HRFlowable(width="100%", thickness=0.5, color=RULE_COLOR, spaceAfter=4))
        story.append(Paragraph(_safe(summary), body_style))

    skill_groups = [
        grp for grp in (structured.get("skills") or [])
        if isinstance(grp, dict) and any(str(i).strip() for i in (grp.get("items") or []))
    ]
    if skill_groups:
        story.append(Paragraph("SKILLS", section_style))
        story.append(HRFlowable(width="100%", thickness=0.5, color=RULE_COLOR, spaceAfter=4))
        for grp in skill_groups:
            cat = str(grp.get("category") or "Skills").strip()
            items = [str(i).strip() for i in (grp.get("items") or []) if str(i).strip()]
            story.append(Paragraph(f"<b>{_safe(cat)}:</b> {_safe(', '.join(items))}", body_style))

    experience = structured.get("experience") or []
    if experience:
        story.append(Paragraph("EXPERIENCE", section_style))
        story.append(HRFlowable(width="100%", thickness=0.5, color=RULE_COLOR, spaceAfter=4))
        for exp in experience:
            title = str(exp.get("title") or "").strip()
            company = str(exp.get("company") or "").strip()
            dates = str(exp.get("dates") or "").strip()
            location = str(exp.get("location") or "").strip()

            header_text = " — ".join(p for p in (title, company) if p) or "Role"
            story.append(Paragraph(_safe(header_text), entry_header_style))
            meta_line = "  |  ".join(p for p in (location, dates) if p)
            if meta_line:
                story.append(Paragraph(_safe(meta_line), entry_meta_style))
            for bullet in exp.get("bullets") or []:
                cleaned = str(bullet).strip()
                if cleaned:
                    story.append(Paragraph(f"•  {_safe(cleaned)}", bullet_style))
            story.append(Spacer(1, 3))

    projects = structured.get("projects") or []
    if projects:
        story.append(Paragraph("PROJECTS", section_style))
        story.append(HRFlowable(width="100%", thickness=0.5, color=RULE_COLOR, spaceAfter=4))
        for proj in projects:
            name = str(proj.get("name") or "").strip() or "Project"
            tech = str(proj.get("technologies") or "").strip()
            dates = str(proj.get("dates") or "").strip()
            header_text = " | ".join(p for p in (name, tech) if p)
            story.append(Paragraph(_safe(header_text), entry_header_style))
            if dates:
                story.append(Paragraph(_safe(dates), entry_meta_style))
            for bullet in proj.get("bullets") or []:
                cleaned = str(bullet).strip()
                if cleaned:
                    story.append(Paragraph(f"•  {_safe(cleaned)}", bullet_style))
            story.append(Spacer(1, 3))

    education = structured.get("education") or []
    if education:
        story.append(Paragraph("EDUCATION", section_style))
        story.append(HRFlowable(width="100%", thickness=0.5, color=RULE_COLOR, spaceAfter=4))
        for edu in education:
            degree = str(edu.get("degree") or "").strip()
            institution = str(edu.get("institution") or "").strip()
            dates = str(edu.get("dates") or "").strip()
            details = str(edu.get("details") or "").strip()
            main_line = " — ".join(p for p in (degree, institution) if p)
            if main_line:
                story.append(Paragraph(_safe(main_line), entry_header_style))
            sub_line = "  |  ".join(p for p in (dates, details) if p)
            if sub_line:
                story.append(Paragraph(_safe(sub_line), entry_meta_style))

    certifications = [str(c).strip() for c in (structured.get("certifications") or []) if str(c).strip()]
    if certifications:
        story.append(Paragraph("CERTIFICATIONS", section_style))
        story.append(HRFlowable(width="100%", thickness=0.5, color=RULE_COLOR, spaceAfter=4))
        for cert in certifications:
            story.append(Paragraph(f"•  {_safe(cert)}", bullet_style))

    if len(story) <= 2 and (record.generated_text or "").strip():
        story.append(Paragraph(_safe(record.generated_text), body_style))

    doc.build(story)
    pdf_bytes = buffer.getvalue()
    buffer.close()
    return pdf_bytes


def _add_docx_section_heading(doc: Document, title: str) -> None:
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(10)
    p.paragraph_format.space_after = Pt(3)
    run = p.add_run(title)
    run.bold = True
    run.font.name = "Calibri"
    run.font.size = Pt(11.5)
    run.font.color.rgb = DOCX_NAVY


def generate_ats_resume_docx(record: GeneratedResume) -> bytes:
    """Render an ATS-friendly single-column DOCX resume from a GeneratedResume record."""
    structured: dict[str, Any] = dict(record.structured_content or {})
    contact: dict[str, Any] = dict(structured.get("contact") or {})

    doc = Document()
    for section in doc.sections:
        section.top_margin = Inches(0.6)
        section.bottom_margin = Inches(0.6)
        section.left_margin = Inches(0.65)
        section.right_margin = Inches(0.65)

    normal_style = doc.styles["Normal"]
    normal_style.font.name = "Calibri"
    normal_style.font.size = Pt(10.5)
    normal_style.font.color.rgb = DOCX_BODY

    # Candidate header
    name_p = doc.add_paragraph()
    name_p.alignment = WD_ALIGN_PARAGRAPH.LEFT
    name_p.paragraph_format.space_after = Pt(2)
    name_run = name_p.add_run(str(contact.get("name") or "").strip() or "Candidate Resume")
    name_run.bold = True
    name_run.font.name = "Calibri"
    name_run.font.size = Pt(18)
    name_run.font.color.rgb = DOCX_NAVY

    contact_parts = [
        str(contact.get("email") or "").strip(),
        str(contact.get("phone") or "").strip(),
        str(contact.get("location") or "").strip(),
        *[str(link).strip() for link in (contact.get("links") or []) if str(link).strip()],
    ]
    contact_line = " | ".join(part for part in contact_parts if part)
    if contact_line:
        cp = doc.add_paragraph()
        cp.paragraph_format.space_after = Pt(6)
        crun = cp.add_run(contact_line)
        crun.font.size = Pt(9.5)
        crun.font.color.rgb = DOCX_MUTED

    summary = str(structured.get("summary") or "").strip()
    if summary:
        _add_docx_section_heading(doc, "PROFESSIONAL SUMMARY")
        sp = doc.add_paragraph(summary)
        sp.paragraph_format.space_after = Pt(4)

    skill_groups = [
        grp for grp in (structured.get("skills") or [])
        if isinstance(grp, dict) and any(str(i).strip() for i in (grp.get("items") or []))
    ]
    if skill_groups:
        _add_docx_section_heading(doc, "SKILLS")
        for grp in skill_groups:
            cat = str(grp.get("category") or "Skills").strip()
            items = [str(i).strip() for i in (grp.get("items") or []) if str(i).strip()]
            kp = doc.add_paragraph()
            kp.paragraph_format.space_after = Pt(2)
            cat_run = kp.add_run(f"{cat}: ")
            cat_run.bold = True
            cat_run.font.color.rgb = DOCX_NAVY
            kp.add_run(", ".join(items))

    experience = structured.get("experience") or []
    if experience:
        _add_docx_section_heading(doc, "EXPERIENCE")
        for exp in experience:
            title = str(exp.get("title") or "").strip()
            company = str(exp.get("company") or "").strip()
            dates = str(exp.get("dates") or "").strip()
            location = str(exp.get("location") or "").strip()

            ep = doc.add_paragraph()
            ep.paragraph_format.space_before = Pt(4)
            ep.paragraph_format.space_after = Pt(1)
            erun = ep.add_run(" — ".join(p for p in (title, company) if p) or "Role")
            erun.bold = True
            erun.font.color.rgb = DOCX_NAVY

            meta = " | ".join(p for p in (location, dates) if p)
            if meta:
                mp = doc.add_paragraph()
                mp.paragraph_format.space_after = Pt(2)
                mrun = mp.add_run(meta)
                mrun.italic = True
                mrun.font.size = Pt(9.5)
                mrun.font.color.rgb = DOCX_MUTED

            for bullet in exp.get("bullets") or []:
                cleaned = str(bullet).strip()
                if cleaned:
                    bp = doc.add_paragraph(cleaned, style="List Bullet")
                    bp.paragraph_format.space_after = Pt(1.5)

    projects = structured.get("projects") or []
    if projects:
        _add_docx_section_heading(doc, "PROJECTS")
        for proj in projects:
            name = str(proj.get("name") or "").strip() or "Project"
            tech = str(proj.get("technologies") or "").strip()
            dates = str(proj.get("dates") or "").strip()

            pp = doc.add_paragraph()
            pp.paragraph_format.space_before = Pt(4)
            pp.paragraph_format.space_after = Pt(1)
            prun = pp.add_run(" | ".join(p for p in (name, tech) if p))
            prun.bold = True
            prun.font.color.rgb = DOCX_NAVY

            if dates:
                dp = doc.add_paragraph()
                dp.paragraph_format.space_after = Pt(2)
                drun = dp.add_run(dates)
                drun.italic = True
                drun.font.size = Pt(9.5)
                drun.font.color.rgb = DOCX_MUTED

            for bullet in proj.get("bullets") or []:
                cleaned = str(bullet).strip()
                if cleaned:
                    bp = doc.add_paragraph(cleaned, style="List Bullet")
                    bp.paragraph_format.space_after = Pt(1.5)

    education = structured.get("education") or []
    if education:
        _add_docx_section_heading(doc, "EDUCATION")
        for edu in education:
            degree = str(edu.get("degree") or "").strip()
            institution = str(edu.get("institution") or "").strip()
            dates = str(edu.get("dates") or "").strip()
            details = str(edu.get("details") or "").strip()
            edp = doc.add_paragraph()
            edp.paragraph_format.space_before = Pt(3)
            edp.paragraph_format.space_after = Pt(1)
            edrun = edp.add_run(" — ".join(p for p in (degree, institution) if p))
            edrun.bold = True
            edrun.font.color.rgb = DOCX_NAVY
            sub = " | ".join(p for p in (dates, details) if p)
            if sub:
                sp = doc.add_paragraph()
                sp.paragraph_format.space_after = Pt(2)
                srun = sp.add_run(sub)
                srun.font.size = Pt(9.5)
                srun.font.color.rgb = DOCX_MUTED

    certifications = [str(c).strip() for c in (structured.get("certifications") or []) if str(c).strip()]
    if certifications:
        _add_docx_section_heading(doc, "CERTIFICATIONS")
        for cert in certifications:
            cp = doc.add_paragraph(cert, style="List Bullet")
            cp.paragraph_format.space_after = Pt(1.5)

    buffer = BytesIO()
    doc.save(buffer)
    docx_bytes = buffer.getvalue()
    buffer.close()
    return docx_bytes
