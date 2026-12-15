from datetime import datetime, timezone
from io import BytesIO
import re
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.pagesizes import LETTER
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.pdfgen import canvas
from reportlab.platypus import (
    HRFlowable,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

from app.models.resume_analysis import ResumeAnalysis

REPORT_DISCLAIMER = (
    "This score is an estimate based on the content of the resume and job description. "
    "It does not guarantee ATS acceptance, interview selection, or employment."
)

NAVY = colors.HexColor("#0F172A")
SLATE_700 = colors.HexColor("#334155")
SLATE_500 = colors.HexColor("#64748B")
SLATE_200 = colors.HexColor("#E2E8F0")
SLATE_50 = colors.HexColor("#F8FAFC")
INDIGO_600 = colors.HexColor("#4F46E5")
INDIGO_50 = colors.HexColor("#EEF2FF")
EMERALD_700 = colors.HexColor("#047857")
AMBER_800 = colors.HexColor("#92400E")


class _NumberedCanvas(canvas.Canvas):
    """Canvas that renders total page counts in the footer across multi-page reports."""

    def __init__(self, *args, analysis_id: int, **kwargs):
        super().__init__(*args, **kwargs)
        self._saved_page_states: list[dict] = []
        self._analysis_id = analysis_id

    def showPage(self) -> None:
        self._saved_page_states.append(dict(self.__dict__))
        self._startPage()

    def save(self) -> None:
        total_pages = len(self._saved_page_states)
        for state in self._saved_page_states:
            self.__dict__.update(state)
            self._draw_chrome(total_pages)
            super().showPage()
        super().save()

    def _draw_chrome(self, total_pages: int) -> None:
        width, height = LETTER
        left = 0.65 * inch
        right = width - 0.65 * inch

        self.saveState()

        # Header bar
        self.setFont("Helvetica-Bold", 9)
        self.setFillColor(INDIGO_600)
        self.drawString(left, height - 0.48 * inch, "ResumeAI")

        self.setFont("Helvetica", 8.5)
        self.setFillColor(SLATE_500)
        self.drawRightString(
            right,
            height - 0.48 * inch,
            f"Resume Match Analysis Report  |  Analysis #{self._analysis_id}",
        )
        self.setStrokeColor(SLATE_200)
        self.setLineWidth(0.75)
        self.line(left, height - 0.58 * inch, right, height - 0.58 * inch)

        # Footer divider & disclaimer
        self.line(left, 0.85 * inch, right, 0.85 * inch)
        self.setFont("Helvetica", 7.2)
        self.setFillColor(SLATE_500)
        self.drawString(
            left,
            0.66 * inch,
            "This score is an estimate based on the content of the resume and job description.",
        )
        self.drawString(
            left,
            0.52 * inch,
            "It does not guarantee ATS acceptance, interview selection, or employment.",
        )

        self.setFont("Helvetica-Bold", 8)
        self.setFillColor(SLATE_700)
        self.drawRightString(
            right,
            0.58 * inch,
            f"ResumeAI  |  Page {self._pageNumber} of {total_pages}",
        )

        self.restoreState()


def _format_iso_date(iso_value: datetime | str | None) -> str:
    if iso_value is None:
        return "N/A"
    if isinstance(iso_value, datetime):
        return iso_value.astimezone(timezone.utc).strftime("%B %d, %Y at %H:%M UTC")
    try:
        parsed = datetime.fromisoformat(str(iso_value).replace("Z", "+00:00"))
        return parsed.astimezone(timezone.utc).strftime("%B %d, %Y at %H:%M UTC")
    except ValueError:
        return str(iso_value)


def _safe_text(value: object, fallback: str = "N/A") -> str:
    if value is None:
        return escape(fallback)
    text = str(value).strip()
    return escape(text) if text else escape(fallback)


def build_safe_report_filename(analysis: ResumeAnalysis) -> str:
    """Construct a safe Content-Disposition attachment filename without path characters."""
    raw_slug = f"{analysis.job_title or 'analysis'}"
    slug = re.sub(r"[^a-zA-Z0-9]+", "-", raw_slug).strip("-").lower()
    slug = slug[:40] or "analysis"
    return f"resumeai-report-{analysis.id}-{slug}.pdf"


def generate_analysis_report_pdf(analysis: ResumeAnalysis) -> bytes:
    """Render a structured multi-page PDF report from a persisted ResumeAnalysis record."""
    buffer = BytesIO()

    doc = SimpleDocTemplate(
        buffer,
        pagesize=LETTER,
        leftMargin=0.65 * inch,
        rightMargin=0.65 * inch,
        topMargin=0.80 * inch,
        bottomMargin=1.05 * inch,
        title=f"ResumeAI Analysis Report #{analysis.id}",
        author="ResumeAI",
    )

    base_styles = getSampleStyleSheet()

    title_style = ParagraphStyle(
        "ReportTitle",
        parent=base_styles["Heading1"],
        fontName="Helvetica-Bold",
        fontSize=20,
        leading=24,
        textColor=NAVY,
        spaceAfter=4,
    )
    subtitle_style = ParagraphStyle(
        "ReportSubtitle",
        parent=base_styles["Normal"],
        fontName="Helvetica",
        fontSize=9.5,
        leading=13,
        textColor=SLATE_500,
        spaceAfter=12,
    )
    section_heading_style = ParagraphStyle(
        "SectionHeading",
        parent=base_styles["Heading2"],
        fontName="Helvetica-Bold",
        fontSize=12.5,
        leading=16,
        textColor=NAVY,
        spaceBefore=12,
        spaceAfter=6,
    )
    body_style = ParagraphStyle(
        "BodyTextClean",
        parent=base_styles["Normal"],
        fontName="Helvetica",
        fontSize=9.5,
        leading=14,
        textColor=SLATE_700,
        spaceAfter=4,
    )
    label_style = ParagraphStyle(
        "CellLabel",
        parent=base_styles["Normal"],
        fontName="Helvetica-Bold",
        fontSize=9,
        leading=13,
        textColor=SLATE_700,
    )
    value_style = ParagraphStyle(
        "CellValue",
        parent=base_styles["Normal"],
        fontName="Helvetica",
        fontSize=9.2,
        leading=13,
        textColor=NAVY,
    )
    bullet_style = ParagraphStyle(
        "BulletItem",
        parent=base_styles["Normal"],
        fontName="Helvetica",
        fontSize=9.5,
        leading=14,
        textColor=SLATE_700,
        leftIndent=14,
        firstLineIndent=-10,
        spaceAfter=5,
    )

    generated_at = datetime.now(timezone.utc).strftime("%B %d, %Y at %H:%M UTC")
    analysis_date = _format_iso_date(analysis.created_at)

    job_desc = getattr(analysis, "job_description", None)
    employment_type = (
        getattr(job_desc, "employment_type", "") if job_desc is not None else ""
    )
    experience_level = (
        getattr(job_desc, "experience_level", "") if job_desc is not None else ""
    )

    story: list = []

    # 1. Header Banner
    story.append(Paragraph("Resume Match Analysis Report", title_style))
    story.append(
        Paragraph(
            f"Generated by ResumeAI on {escape(generated_at)}  ·  Analysis ID: #{analysis.id}",
            subtitle_style,
        )
    )
    story.append(HRFlowable(width="100%", thickness=1, color=SLATE_200, spaceAfter=12))

    # 2. Candidate Resume & Job Information Table
    story.append(Paragraph("Candidate &amp; Target Role Summary", section_heading_style))

    info_rows: list[list] = [
        [
            Paragraph("Candidate Resume", label_style),
            Paragraph(_safe_text(analysis.resume_file_name), value_style),
        ],
        [
            Paragraph("Analysis Date", label_style),
            Paragraph(escape(analysis_date), value_style),
        ],
        [
            Paragraph("Target Job Title", label_style),
            Paragraph(_safe_text(analysis.job_title), value_style),
        ],
        [
            Paragraph("Company Name", label_style),
            Paragraph(_safe_text(analysis.company_name), value_style),
        ],
    ]
    if employment_type and employment_type.strip():
        info_rows.append(
            [
                Paragraph("Employment Type", label_style),
                Paragraph(_safe_text(employment_type), value_style),
            ]
        )
    if experience_level and experience_level.strip():
        info_rows.append(
            [
                Paragraph("Experience Level", label_style),
                Paragraph(_safe_text(experience_level), value_style),
            ]
        )

    info_table = Table(info_rows, colWidths=[1.85 * inch, 5.35 * inch])
    info_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (0, -1), SLATE_50),
                ("BACKGROUND", (1, 0), (1, -1), colors.white),
                ("BOX", (0, 0), (-1, -1), 0.75, SLATE_200),
                ("INNERGRID", (0, 0), (-1, -1), 0.5, SLATE_200),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("TOPPADDING", (0, 0), (-1, -1), 6),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
                ("LEFTPADDING", (0, 0), (-1, -1), 9),
                ("RIGHTPADDING", (0, 0), (-1, -1), 9),
            ]
        )
    )
    story.append(info_table)
    story.append(Spacer(1, 10))

    # 3. Match Score Breakdown Table
    story.append(Paragraph("Match Score Breakdown", section_heading_style))

    overall = round(float(analysis.overall_score or 0.0), 2)
    skill_score = round(float(analysis.skill_match_score or 0.0), 2)
    keyword_score = round(float(analysis.keyword_match_score or 0.0), 2)
    similarity_score = round(float(analysis.similarity_score or 0.0), 2)

    score_rows = [
        [
            Paragraph("Metric", label_style),
            Paragraph("Weight", label_style),
            Paragraph("Score (0–100)", label_style),
        ],
        [
            Paragraph("<b>Overall Match Score (Estimate)</b>", value_style),
            Paragraph("100%", value_style),
            Paragraph(f"<b>{overall:.1f}%</b>", value_style),
        ],
        [
            Paragraph("Skill Coverage", value_style),
            Paragraph("50%", value_style),
            Paragraph(f"{skill_score:.1f}%", value_style),
        ],
        [
            Paragraph("Keyword Relevance", value_style),
            Paragraph("30%", value_style),
            Paragraph(f"{keyword_score:.1f}%", value_style),
        ],
        [
            Paragraph("TF-IDF Text Similarity", value_style),
            Paragraph("20%", value_style),
            Paragraph(f"{similarity_score:.1f}%", value_style),
        ],
    ]
    score_table = Table(score_rows, colWidths=[3.6 * inch, 1.4 * inch, 2.2 * inch])
    score_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), SLATE_50),
                ("BACKGROUND", (0, 1), (-1, 1), INDIGO_50),
                ("BOX", (0, 0), (-1, -1), 0.75, SLATE_200),
                ("INNERGRID", (0, 0), (-1, -1), 0.5, SLATE_200),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("TOPPADDING", (0, 0), (-1, -1), 6),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
                ("LEFTPADDING", (0, 0), (-1, -1), 9),
                ("RIGHTPADDING", (0, 0), (-1, -1), 9),
            ]
        )
    )
    story.append(score_table)
    story.append(Spacer(1, 10))

    # 4. Skills Analysis
    matched = [str(s) for s in (analysis.matched_skills or []) if str(s).strip()]
    missing = [str(s) for s in (analysis.missing_skills or []) if str(s).strip()]

    story.append(Paragraph("Skills Analysis", section_heading_style))

    matched_heading = Paragraph(
        f"<font color='#047857'><b>Matched Skills ({len(matched)})</b></font>",
        body_style,
    )
    matched_text = (
        ", ".join(escape(skill) for skill in matched)
        if matched
        else "No overlapping skills from the dictionary were detected."
    )
    story.append(matched_heading)
    story.append(Paragraph(matched_text, body_style))
    story.append(Spacer(1, 6))

    missing_heading = Paragraph(
        f"<font color='#92400E'><b>Missing Skills ({len(missing)})</b></font>",
        body_style,
    )
    missing_text = (
        ", ".join(escape(skill) for skill in missing)
        if missing
        else "No missing skills detected from this job description."
    )
    story.append(missing_heading)
    story.append(Paragraph(missing_text, body_style))
    story.append(Spacer(1, 10))

    # 5. Recommendations
    recommendations = [
        str(item).strip()
        for item in (analysis.recommendations or [])
        if str(item).strip()
    ]

    story.append(Paragraph("Improvement Recommendations", section_heading_style))
    if not recommendations:
        story.append(
            Paragraph(
                "No specific improvement suggestions were recorded for this analysis.",
                body_style,
            )
        )
    else:
        for rec in recommendations:
            story.append(Paragraph(f"•  {escape(rec)}", bullet_style))

    story.append(Spacer(1, 10))
    story.append(
        Paragraph(
            f"<i>Disclaimer: {escape(REPORT_DISCLAIMER)}</i>",
            ParagraphStyle(
                "BodyDisclaimer",
                parent=body_style,
                fontSize=8.2,
                leading=12,
                textColor=SLATE_500,
            ),
        )
    )

    doc.build(
        story,
        canvasmaker=lambda *args, **kwargs: _NumberedCanvas(
            *args, analysis_id=analysis.id, **kwargs
        ),
    )

    pdf_bytes = buffer.getvalue()
    buffer.close()
    return pdf_bytes
