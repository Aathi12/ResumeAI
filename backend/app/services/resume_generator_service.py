from copy import deepcopy
import re
from typing import Any

from app.services.analysis_service import (
    analyze_resume_against_job,
    extract_keywords,
    extract_skills,
)
from app.services.resume_parser_service import parse_resume_text

WEAK_OPENING_REPLACEMENTS: tuple[tuple[re.Pattern[str], str], ...] = (
    (re.compile(r"^(?:was\s+)?responsible\s+for\s+(?:the\s+)?", re.IGNORECASE), "Managed and delivered "),
    (re.compile(r"^worked\s+on\s+(?:the\s+)?", re.IGNORECASE), "Developed and maintained "),
    (re.compile(r"^helped\s+(?:with|to)\s+", re.IGNORECASE), "Collaborated to "),
    (re.compile(r"^assisted\s+(?:in|with)\s+", re.IGNORECASE), "Supported "),
    (re.compile(r"^participated\s+in\s+", re.IGNORECASE), "Contributed to "),
    (re.compile(r"^involved\s+in\s+", re.IGNORECASE), "Contributed to "),
    (re.compile(r"^tasked\s+with\s+", re.IGNORECASE), "Executed "),
)

CANONICAL_VERB_CAPITALIZATION = re.compile(
    r"^(managed|developed|built|created|implemented|designed|engineered|tested|"
    r"deployed|optimized|automated|maintained|led|collaborated|supported|"
    r"contributed|executed|analyzed|integrated|improved)\b",
    re.IGNORECASE,
)


def _format_sentence(text: str) -> str:
    cleaned = re.sub(r"\s+", " ", (text or "").strip())
    if not cleaned:
        return ""
    cleaned = cleaned[0].upper() + cleaned[1:]
    if cleaned[-1] not in ".!?":
        cleaned = f"{cleaned}."
    return cleaned


def _improve_bullet_text(bullet: str, job_keywords_set: set[str]) -> tuple[str, int]:
    """Refine phrasing of an existing resume bullet without inventing facts or skills."""
    text = re.sub(r"\s+", " ", (bullet or "").strip())
    if not text:
        return "", 0

    for pattern, replacement in WEAK_OPENING_REPLACEMENTS:
        if pattern.match(text):
            text = pattern.sub(replacement, text, count=1).strip()
            break

    if CANONICAL_VERB_CAPITALIZATION.match(text):
        text = text[0].upper() + text[1:]

    formatted = _format_sentence(text)
    bullet_keywords = set(extract_keywords(formatted))
    overlap_score = len(bullet_keywords & job_keywords_set)
    return formatted, overlap_score


def _build_tailored_summary(
    parsed_resume: dict[str, Any],
    job_title: str,
    company_name: str,
    matched_skills: list[str],
    verified_skills: list[str],
    job_keywords: list[str],
) -> str:
    """Create a grounded summary tailored to the target role using only original resume facts."""
    experience = parsed_resume.get("experience") or []
    projects = parsed_resume.get("projects") or []
    education = parsed_resume.get("education") or []
    original_summary = (parsed_resume.get("summary") or "").strip()

    role_titles = [
        str(entry.get("title") or "").strip()
        for entry in experience
        if str(entry.get("title") or "").strip()
        and str(entry.get("title") or "").strip().lower() not in {"role", "experience highlights", "resume highlights"}
    ]

    lead_role = role_titles[0] if role_titles else ""
    target_clause = f"targeting the {job_title} position"
    if company_name:
        target_clause = f"targeting the {job_title} position at {company_name}"

    if lead_role:
        opener = f"{lead_role} {target_clause}"
    elif education:
        degree = str(education[0].get("degree") or "").strip()
        opener = f"Candidate with background in {degree} {target_clause}" if degree else f"Candidate {target_clause}"
    else:
        opener = f"Candidate {target_clause}"

    prioritized_skills = matched_skills[:6] if matched_skills else verified_skills[:6]
    sentences: list[str] = []

    if prioritized_skills:
        skill_phrase = ", ".join(prioritized_skills)
        sentences.append(f"{opener}, bringing verified experience in {skill_phrase}.")
    else:
        sentences.append(f"{opener}.")

    # Extract an authentic supporting highlight from the original summary or experience bullets
    if original_summary:
        # Keep first meaningful sentence from original summary if distinct
        first_sentence = re.split(r"(?<=[.!?])\s+", original_summary)[0].strip()
        if first_sentence and len(first_sentence.split()) >= 5:
            sentences.append(_format_sentence(first_sentence))
    elif experience and experience[0].get("bullets"):
        top_bullet = str(experience[0]["bullets"][0]).strip()
        if top_bullet:
            sentences.append(_format_sentence(f"Demonstrated background: {top_bullet}"))
    elif projects:
        project_names = [str(p.get("name") or "").strip() for p in projects[:2] if str(p.get("name") or "").strip()]
        if project_names:
            sentences.append(
                f"Applied technical capabilities across hands-on project work including {', '.join(project_names)}."
            )

    # Highlight additional verified domain keywords present in both resume and JD without fabricating
    secondary_verified = [s for s in verified_skills if s not in prioritized_skills][:4]
    if secondary_verified:
        sentences.append(
            f"Additional verified competencies include {', '.join(secondary_verified)}."
        )

    return " ".join(sentences).strip()


def _reorganize_skills(
    verified_skills: list[str],
    matched_skills: list[str],
) -> list[dict[str, Any]]:
    """Order and group verified original skills with target-matched skills prioritized first."""
    matched_set_lower = {skill.lower() for skill in matched_skills}
    matched_ordered: list[str] = []
    seen_matched: set[str] = set()

    # Preserve job description priority order for matched skills
    for skill in matched_skills:
        lower = skill.lower()
        if lower not in seen_matched:
            seen_matched.add(lower)
            matched_ordered.append(skill)

    additional_verified: list[str] = []
    seen_additional: set[str] = set()
    for skill in verified_skills:
        lower = skill.lower()
        if lower in matched_set_lower or lower in seen_additional:
            continue
        seen_additional.add(lower)
        additional_verified.append(skill)

    groups: list[dict[str, Any]] = []
    if matched_ordered:
        groups.append(
            {
                "category": "Target-Role Matched Skills",
                "items": matched_ordered,
            }
        )
    if additional_verified:
        groups.append(
            {
                "category": "Additional Verified Skills" if matched_ordered else "Core Skills",
                "items": additional_verified,
            }
        )
    return groups


def _tailor_experience_entries(
    experience: list[dict[str, Any]],
    job_keywords_set: set[str],
) -> list[dict[str, Any]]:
    """Refine experience bullets and prioritize most job-relevant bullets while locking metadata."""
    tailored: list[dict[str, Any]] = []
    for entry in experience:
        original_bullets = [str(b).strip() for b in (entry.get("bullets") or []) if str(b).strip()]
        scored_bullets: list[tuple[int, int, str]] = []
        for idx, bullet in enumerate(original_bullets):
            improved, overlap = _improve_bullet_text(bullet, job_keywords_set)
            if improved:
                scored_bullets.append((overlap, -idx, improved))

        # Sort highest job relevance first, breaking ties by original order
        scored_bullets.sort(key=lambda item: (item[0], item[1]), reverse=True)
        tailored_bullets = [item[2] for item in scored_bullets]

        tailored.append(
            {
                "title": str(entry.get("title") or "").strip(),
                "company": str(entry.get("company") or "").strip(),
                "dates": str(entry.get("dates") or "").strip(),
                "location": str(entry.get("location") or "").strip(),
                "bullets": tailored_bullets,
                "original_bullets": original_bullets,
            }
        )
    return tailored


def _tailor_project_entries(
    projects: list[dict[str, Any]],
    job_keywords_set: set[str],
) -> list[dict[str, Any]]:
    """Refine project bullets by relevance while keeping project identity and dates intact."""
    tailored: list[dict[str, Any]] = []
    for entry in projects:
        original_bullets = [str(b).strip() for b in (entry.get("bullets") or []) if str(b).strip()]
        scored_bullets: list[tuple[int, int, str]] = []
        for idx, bullet in enumerate(original_bullets):
            improved, overlap = _improve_bullet_text(bullet, job_keywords_set)
            if improved:
                scored_bullets.append((overlap, -idx, improved))

        scored_bullets.sort(key=lambda item: (item[0], item[1]), reverse=True)
        tailored.append(
            {
                "name": str(entry.get("name") or "").strip(),
                "dates": str(entry.get("dates") or "").strip(),
                "technologies": str(entry.get("technologies") or "").strip(),
                "bullets": [item[2] for item in scored_bullets],
                "original_bullets": original_bullets,
            }
        )
    return tailored


def render_ats_resume_text(structured: dict[str, Any]) -> str:
    """Render structured resume sections into clean, ATS-readable single-column plain text."""
    lines: list[str] = []

    contact = structured.get("contact") or {}
    name = str(contact.get("name") or "").strip()
    if name:
        lines.append(name)

    contact_parts = [
        str(contact.get("email") or "").strip(),
        str(contact.get("phone") or "").strip(),
        str(contact.get("location") or "").strip(),
        *[str(link).strip() for link in (contact.get("links") or []) if str(link).strip()],
    ]
    contact_line = " | ".join(part for part in contact_parts if part)
    if contact_line:
        lines.append(contact_line)

    summary = str(structured.get("summary") or "").strip()
    if summary:
        lines.extend(["", "PROFESSIONAL SUMMARY", summary])

    skill_groups = structured.get("skills") or []
    non_empty_groups = [
        grp for grp in skill_groups
        if isinstance(grp, dict) and any(str(item).strip() for item in (grp.get("items") or []))
    ]
    if non_empty_groups:
        lines.extend(["", "SKILLS"])
        for grp in non_empty_groups:
            cat = str(grp.get("category") or "Skills").strip()
            items = [str(item).strip() for item in (grp.get("items") or []) if str(item).strip()]
            lines.append(f"{cat}: {', '.join(items)}")

    experience = structured.get("experience") or []
    if experience:
        lines.extend(["", "EXPERIENCE"])
        for exp in experience:
            header_parts = [
                str(exp.get("title") or "").strip(),
                str(exp.get("company") or "").strip(),
                str(exp.get("location") or "").strip(),
                str(exp.get("dates") or "").strip(),
            ]
            header = " | ".join(part for part in header_parts if part)
            if header:
                lines.append(header)
            for bullet in exp.get("bullets") or []:
                cleaned = str(bullet).strip()
                if cleaned:
                    lines.append(f"- {cleaned}")
            lines.append("")

    projects = structured.get("projects") or []
    if projects:
        lines.extend(["", "PROJECTS"])
        for proj in projects:
            header_parts = [
                str(proj.get("name") or "").strip(),
                str(proj.get("technologies") or "").strip(),
                str(proj.get("dates") or "").strip(),
            ]
            header = " | ".join(part for part in header_parts if part)
            if header:
                lines.append(header)
            for bullet in proj.get("bullets") or []:
                cleaned = str(bullet).strip()
                if cleaned:
                    lines.append(f"- {cleaned}")
            lines.append("")

    education = structured.get("education") or []
    if education:
        lines.extend(["", "EDUCATION"])
        for edu in education:
            parts = [
                str(edu.get("degree") or "").strip(),
                str(edu.get("institution") or "").strip(),
                str(edu.get("dates") or "").strip(),
                str(edu.get("details") or "").strip(),
            ]
            row = " | ".join(part for part in parts if part)
            if row:
                lines.append(row)

    certifications = [str(c).strip() for c in (structured.get("certifications") or []) if str(c).strip()]
    if certifications:
        lines.extend(["", "CERTIFICATIONS"])
        for cert in certifications:
            lines.append(f"- {cert}")

    rendered = "\n".join(lines).strip()
    return re.sub(r"\n{3,}", "\n\n", rendered)


def generate_tailored_resume_payload(
    original_resume_text: str,
    job_title: str,
    company_name: str,
    job_description_text: str,
) -> dict[str, Any]:
    """Generate a tailored, ATS-friendly resume strictly grounded in the original resume."""
    safe_original = (original_resume_text or "").strip()
    safe_jd = (job_description_text or "").strip()
    clean_title = (job_title or "").strip()
    clean_company = (company_name or "").strip()

    parsed = parse_resume_text(safe_original)
    baseline_analysis = analyze_resume_against_job(safe_original, safe_jd)

    verified_skills = parsed["verified_skills"]
    matched_skills = baseline_analysis.matched_skills
    missing_skills = baseline_analysis.missing_skills
    job_keywords = extract_keywords(safe_jd)
    job_keywords_set = set(job_keywords)

    tailored_summary = _build_tailored_summary(
        parsed_resume=parsed,
        job_title=clean_title,
        company_name=clean_company,
        matched_skills=matched_skills,
        verified_skills=verified_skills,
        job_keywords=job_keywords,
    )
    reorganized_skills = _reorganize_skills(
        verified_skills=verified_skills,
        matched_skills=matched_skills,
    )
    tailored_experience = _tailor_experience_entries(parsed["experience"], job_keywords_set)
    tailored_projects = _tailor_project_entries(parsed["projects"], job_keywords_set)

    structured_content: dict[str, Any] = {
        "contact": parsed["contact"],
        "summary": tailored_summary,
        "skills": reorganized_skills,
        "experience": tailored_experience,
        "projects": tailored_projects,
        "education": parsed["education"],
        "certifications": parsed["certifications"],
    }

    generated_text = render_ats_resume_text(structured_content)
    tailored_analysis = analyze_resume_against_job(generated_text, safe_jd)

    # Guarantee accuracy: matched skills in generated resume must remain grounded in original verified skills
    verified_lower = {s.lower() for s in verified_skills}
    grounded_matched = [
        skill for skill in tailored_analysis.matched_skills
        if skill.lower() in verified_lower
    ]

    tailoring_notes: list[str] = [
        "Preserved candidate identity, contact details, education records, and employment dates verbatim from the original resume.",
    ]
    if matched_skills:
        tailoring_notes.append(
            f"Prioritized {len(matched_skills)} verified skill(s) matching the target role: {', '.join(matched_skills[:6])}."
        )
    if missing_skills:
        tailoring_notes.append(
            f"Intentionally omitted {len(missing_skills)} target job skill(s) not present in your original resume ({', '.join(missing_skills[:5])})."
        )
    if tailored_experience:
        tailoring_notes.append(
            "Ordered experience bullet points by relevance to the target job description and standardized action phrasing without adding new duties or claims."
        )

    version_label = f"{clean_title} - {clean_company}" if clean_company else clean_title
    version_label = version_label[:200]

    return {
        "version_label": version_label,
        "structured_content": structured_content,
        "generated_text": generated_text,
        "ats_score": tailored_analysis.overall_score,
        "original_ats_score": baseline_analysis.overall_score,
        "skill_match_score": tailored_analysis.skill_match_score,
        "keyword_match_score": tailored_analysis.keyword_match_score,
        "similarity_score": tailored_analysis.similarity_score,
        "matched_skills": grounded_matched or matched_skills,
        "missing_skills": missing_skills,
        "verified_resume_skills": verified_skills,
        "tailoring_notes": tailoring_notes,
    }


def apply_tailored_resume_edits(
    existing_structured: dict[str, Any],
    updates: dict[str, Any],
    job_description_text: str,
    verified_resume_skills: list[str],
    existing_missing_skills: list[str],
) -> dict[str, Any]:
    """Apply user edits while locking immutable identity, education, and employment dates."""
    merged = deepcopy(existing_structured or {})

    # Lock contact, education, and certifications to original extracted values
    if isinstance(updates.get("summary"), str):
        merged["summary"] = updates["summary"].strip()

    if isinstance(updates.get("skills"), list):
        sanitized_groups: list[dict[str, Any]] = []
        for group in updates["skills"]:
            if not isinstance(group, dict):
                continue
            category = str(group.get("category") or "Skills").strip()[:80]
            raw_items = group.get("items") or []
            if not isinstance(raw_items, list):
                continue
            items = [
                str(item).strip()
                for item in raw_items
                if isinstance(item, str) and str(item).strip()
            ]
            if items:
                sanitized_groups.append({"category": category or "Skills", "items": items})
        merged["skills"] = sanitized_groups

    if isinstance(updates.get("experience"), list):
        existing_exp = merged.get("experience") or []
        updated_exp: list[dict[str, Any]] = []
        for idx, base_item in enumerate(existing_exp):
            item_copy = deepcopy(base_item)
            if idx < len(updates["experience"]) and isinstance(updates["experience"][idx], dict):
                incoming_bullets = updates["experience"][idx].get("bullets")
                if isinstance(incoming_bullets, list):
                    item_copy["bullets"] = [
                        str(b).strip()
                        for b in incoming_bullets
                        if isinstance(b, str) and str(b).strip()
                    ]
            updated_exp.append(item_copy)
        merged["experience"] = updated_exp

    if isinstance(updates.get("projects"), list):
        existing_proj = merged.get("projects") or []
        updated_proj: list[dict[str, Any]] = []
        for idx, base_item in enumerate(existing_proj):
            item_copy = deepcopy(base_item)
            if idx < len(updates["projects"]) and isinstance(updates["projects"][idx], dict):
                incoming_bullets = updates["projects"][idx].get("bullets")
                if isinstance(incoming_bullets, list):
                    item_copy["bullets"] = [
                        str(b).strip()
                        for b in incoming_bullets
                        if isinstance(b, str) and str(b).strip()
                    ]
            updated_proj.append(item_copy)
        merged["projects"] = updated_proj

    generated_text = render_ats_resume_text(merged)
    recomputed = analyze_resume_against_job(generated_text, job_description_text or "")

    verified_lower = {s.lower() for s in (verified_resume_skills or [])}
    current_extracted = extract_skills(generated_text)
    unverified_added = [
        skill for skill in current_extracted
        if skill.lower() not in verified_lower
    ]

    notes = [
        "Saved your edited tailored resume while keeping candidate identity, contact info, education, and employment dates locked to the original resume."
    ]
    if unverified_added:
        notes.append(
            f"Accuracy reminder: the edited text mentions skill(s) not detected in your original resume ({', '.join(unverified_added[:5])}). Ensure you genuinely possess any listed skills."
        )

    return {
        "structured_content": merged,
        "generated_text": generated_text,
        "ats_score": recomputed.overall_score,
        "skill_match_score": recomputed.skill_match_score,
        "keyword_match_score": recomputed.keyword_match_score,
        "similarity_score": recomputed.similarity_score,
        "matched_skills": recomputed.matched_skills,
        "missing_skills": recomputed.missing_skills or existing_missing_skills,
        "tailoring_notes": notes,
    }
