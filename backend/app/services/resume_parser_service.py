import re
from typing import Any

from app.services.analysis_service import extract_skills

EMAIL_PATTERN = re.compile(r"[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+")
PHONE_PATTERN = re.compile(
    r"(?:\+?\d{1,3}[\s.-]?)?(?:\(\d{3}\)|\d{3})[\s.-]?\d{3}[\s.-]?\d{4}"
)
URL_PATTERN = re.compile(
    r"(?:https?://[^\s,|]+|(?:www\.)?(?:linkedin\.com|github\.com)/[^\s,|]+)",
    re.IGNORECASE,
)
DATE_RANGE_PATTERN = re.compile(
    r"(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+\d{4}|\b(?:19|20)\d{2})"
    r"(?:\s*(?:-|–|—|to)\s*"
    r"(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+\d{4}|\b(?:19|20)\d{2}|present|current|now))?",
    re.IGNORECASE,
)
BULLET_PREFIX_PATTERN = re.compile(r"^\s*(?:[•\-\*▪◦‣–—]|\d+\.)\s+")

SECTION_ALIASES: dict[str, tuple[str, ...]] = {
    "summary": (
        "summary",
        "professional summary",
        "career summary",
        "executive summary",
        "profile",
        "professional profile",
        "objective",
        "career objective",
        "about",
        "about me",
    ),
    "skills": (
        "skills",
        "technical skills",
        "core skills",
        "core competencies",
        "key skills",
        "technologies",
        "tech stack",
        "skills & tools",
        "tools & technologies",
    ),
    "experience": (
        "experience",
        "work experience",
        "professional experience",
        "employment history",
        "work history",
        "relevant experience",
        "career history",
    ),
    "projects": (
        "projects",
        "key projects",
        "selected projects",
        "personal projects",
        "academic projects",
        "technical projects",
    ),
    "education": (
        "education",
        "academic background",
        "educational background",
        "qualifications",
        "education & training",
    ),
    "certifications": (
        "certifications",
        "certificates",
        "licenses",
        "licenses & certifications",
        "certifications & licenses",
        "awards & certifications",
    ),
}


def _match_section_heading(line: str) -> str | None:
    cleaned = re.sub(r"[:|\-–—_]+$", "", line.strip()).strip().lower()
    cleaned = re.sub(r"\s+", " ", cleaned)
    if not cleaned or len(cleaned) > 45:
        return None
    for section_key, aliases in SECTION_ALIASES.items():
        if cleaned in aliases:
            return section_key
    return None


def _extract_contact_info(header_lines: list[str]) -> dict[str, Any]:
    joined_header = " | ".join(header_lines)

    email_match = EMAIL_PATTERN.search(joined_header)
    email = email_match.group(0) if email_match else ""

    phone_match = PHONE_PATTERN.search(joined_header)
    phone = phone_match.group(0).strip() if phone_match else ""

    links: list[str] = []
    for match in URL_PATTERN.finditer(joined_header):
        url = match.group(0).rstrip(".,;)")
        if url not in links:
            links.append(url)

    candidate_name = ""
    location = ""

    for idx, raw_line in enumerate(header_lines):
        line = raw_line.strip()
        if not line:
            continue

        # First clean line without contact tokens is typically the candidate's name
        if not candidate_name and idx <= 2:
            if (
                not EMAIL_PATTERN.search(line)
                and not PHONE_PATTERN.search(line)
                and not URL_PATTERN.search(line)
                and len(line.split()) <= 6
            ):
                candidate_name = line
                continue

        # Detect optional city/state/country token after stripping email/phone/urls
        stripped = EMAIL_PATTERN.sub("", line)
        stripped = PHONE_PATTERN.sub("", stripped)
        stripped = URL_PATTERN.sub("", stripped)
        for part in re.split(r"[|•·]+", stripped):
            token = part.strip(" ,;-")
            if (
                not location
                and token
                and token != candidate_name
                and len(token) <= 50
                and ("," in token or any(w in token.lower() for w in ("remote", "usa", "uk", "india", "canada")))
            ):
                location = token

    return {
        "name": candidate_name,
        "email": email,
        "phone": phone,
        "location": location,
        "links": links,
    }


def _split_bullet_lines(lines: list[str]) -> list[str]:
    bullets: list[str] = []
    current = ""
    for raw in lines:
        stripped = raw.strip()
        if not stripped:
            continue
        if BULLET_PREFIX_PATTERN.match(raw):
            if current:
                bullets.append(current.strip())
            current = BULLET_PREFIX_PATTERN.sub("", stripped).strip()
        else:
            if current:
                current = f"{current} {stripped}"
            else:
                bullets.append(stripped)
    if current:
        bullets.append(current.strip())
    return [b for b in bullets if b]


def _extract_date_from_line(line: str) -> tuple[str, str]:
    """Return (remaining_text_without_date, date_range) from a header line."""
    match = DATE_RANGE_PATTERN.search(line)
    if not match:
        return line.strip(), ""
    date_str = match.group(0).strip()
    before = line[: match.start()].strip(" |,-–—\t")
    after = line[match.end() :].strip(" |,-–—\t")
    remainder = " | ".join(part for part in (before, after) if part)
    return remainder, date_str


def _parse_experience_section(lines: list[str]) -> list[dict[str, Any]]:
    if not lines:
        return []

    entries: list[dict[str, Any]] = []
    current_entry: dict[str, Any] | None = None
    body_lines: list[str] = []

    def _flush() -> None:
        nonlocal current_entry, body_lines
        if current_entry is not None:
            current_entry["bullets"] = _split_bullet_lines(body_lines)
            if current_entry["title"] or current_entry["company"] or current_entry["bullets"]:
                entries.append(current_entry)
        elif body_lines:
            bullets = _split_bullet_lines(body_lines)
            if bullets:
                entries.append(
                    {
                        "title": "Experience Highlights",
                        "company": "",
                        "dates": "",
                        "location": "",
                        "bullets": bullets,
                    }
                )
        current_entry = None
        body_lines = []

    for raw in lines:
        line = raw.strip()
        if not line:
            continue

        is_bullet = bool(BULLET_PREFIX_PATTERN.match(raw))
        has_date = bool(DATE_RANGE_PATTERN.search(line))

        if not is_bullet and has_date:
            _flush()
            remainder, dates = _extract_date_from_line(line)
            title = remainder
            company = ""
            location = ""

            for sep in (" | ", " at ", " — ", " – ", " - "):
                if sep in remainder:
                    parts = [p.strip() for p in remainder.split(sep, 1)]
                    title = parts[0]
                    company = parts[1] if len(parts) > 1 else ""
                    break

            current_entry = {
                "title": title or "Role",
                "company": company,
                "dates": dates,
                "location": location,
                "bullets": [],
            }
        elif (
            current_entry is not None
            and not current_entry["company"]
            and not body_lines
            and not is_bullet
            and len(line.split()) <= 8
        ):
            # Often the line immediately under a title/date line is Company | Location
            if "|" in line:
                parts = [p.strip() for p in line.split("|", 1)]
                current_entry["company"] = parts[0]
                current_entry["location"] = parts[1] if len(parts) > 1 else ""
            else:
                current_entry["company"] = line
        else:
            body_lines.append(raw)

    _flush()
    return entries


def _parse_projects_section(lines: list[str]) -> list[dict[str, Any]]:
    if not lines:
        return []

    projects: list[dict[str, Any]] = []
    current: dict[str, Any] | None = None
    body_lines: list[str] = []

    def _flush() -> None:
        nonlocal current, body_lines
        if current is not None:
            current["bullets"] = _split_bullet_lines(body_lines)
            projects.append(current)
        elif body_lines:
            projects.append(
                {
                    "name": "Selected Projects",
                    "dates": "",
                    "technologies": "",
                    "bullets": _split_bullet_lines(body_lines),
                }
            )
        current = None
        body_lines = []

    for raw in lines:
        line = raw.strip()
        if not line:
            continue
        is_bullet = bool(BULLET_PREFIX_PATTERN.match(raw))
        looks_like_project_header = (
            not is_bullet
            and (
                "|" in line
                or bool(DATE_RANGE_PATTERN.search(line))
                or (len(line.split()) <= 7 and not line.endswith("."))
            )
        )
        if looks_like_project_header and (current is None or body_lines):
            _flush()
            remainder, dates = _extract_date_from_line(line)
            name = remainder
            technologies = ""
            if "|" in remainder:
                parts = [p.strip() for p in remainder.split("|", 1)]
                name = parts[0]
                technologies = parts[1] if len(parts) > 1 else ""
            current = {
                "name": name or "Project",
                "dates": dates,
                "technologies": technologies,
                "bullets": [],
            }
        else:
            body_lines.append(raw)

    _flush()
    return projects


def _parse_education_section(lines: list[str]) -> list[dict[str, Any]]:
    if not lines:
        return []

    entries: list[dict[str, Any]] = []
    for raw in lines:
        line = BULLET_PREFIX_PATTERN.sub("", raw.strip()).strip()
        if not line:
            continue
        remainder, dates = _extract_date_from_line(line)
        degree = remainder
        institution = ""
        details = ""

        if "|" in remainder:
            parts = [p.strip() for p in remainder.split("|")]
            degree = parts[0]
            institution = parts[1] if len(parts) > 1 else ""
            details = " | ".join(parts[2:]) if len(parts) > 2 else ""
        elif " - " in remainder:
            parts = [p.strip() for p in remainder.split(" - ", 1)]
            degree = parts[0]
            institution = parts[1] if len(parts) > 1 else ""

        # Attach pure detail/GPA lines to the previous entry if applicable
        if (
            entries
            and not dates
            and not institution
            and any(k in line.lower() for k in ("gpa", "cgpa", "honors", "coursework", "cum laude"))
        ):
            prev_details = entries[-1]["details"]
            entries[-1]["details"] = f"{prev_details}; {line}".strip("; ")
        else:
            entries.append(
                {
                    "degree": degree,
                    "institution": institution,
                    "dates": dates,
                    "details": details,
                }
            )
    return entries


def _parse_raw_skills(lines: list[str], full_text: str) -> list[str]:
    """Return canonical dictionary skills plus explicit skill list tokens present in the resume."""
    verified = extract_skills(full_text)
    seen_lower = {skill.lower() for skill in verified}

    for raw in lines:
        cleaned = BULLET_PREFIX_PATTERN.sub("", raw.strip())
        # Strip optional category prefixes such as "Languages: Python, SQL"
        if ":" in cleaned:
            _, cleaned = cleaned.split(":", 1)
        for token in re.split(r"[,|;/•]+", cleaned):
            item = token.strip()
            if not item or len(item) > 40 or len(item.split()) > 4:
                continue
            if item.lower() not in seen_lower:
                seen_lower.add(item.lower())
                verified.append(item)
    return verified


def parse_resume_text(resume_text: str) -> dict[str, Any]:
    """Parse extracted PDF resume text into structured sections without inventing data."""
    raw_lines = (resume_text or "").splitlines()
    non_empty_lines = [line.rstrip() for line in raw_lines if line.strip()]

    header_lines: list[str] = []
    sections: dict[str, list[str]] = {
        "summary": [],
        "skills": [],
        "experience": [],
        "projects": [],
        "education": [],
        "certifications": [],
    }
    current_section: str | None = None

    for line in non_empty_lines:
        matched_section = _match_section_heading(line)
        if matched_section is not None:
            current_section = matched_section
            continue

        if current_section is None:
            header_lines.append(line)
        else:
            sections[current_section].append(line)

    contact = _extract_contact_info(header_lines[:8])

    # Any extra prose lines in header_lines that aren't contact details may be a top summary
    summary_text = " ".join(s.strip() for s in sections["summary"] if s.strip()).strip()
    if not summary_text and len(header_lines) > 3:
        prose_candidates = [
            line.strip()
            for line in header_lines[1:]
            if len(line.split()) >= 8
            and not EMAIL_PATTERN.search(line)
            and not PHONE_PATTERN.search(line)
            and not URL_PATTERN.search(line)
        ]
        summary_text = " ".join(prose_candidates).strip()

    experience_entries = _parse_experience_section(sections["experience"])
    project_entries = _parse_projects_section(sections["projects"])
    education_entries = _parse_education_section(sections["education"])
    certifications = [
        BULLET_PREFIX_PATTERN.sub("", line.strip()).strip()
        for line in sections["certifications"]
        if line.strip()
    ]
    verified_skills = _parse_raw_skills(sections["skills"], resume_text or "")

    # Fallback if the PDF had unstructured text with no recognized Experience/Summary headers
    if (
        not summary_text
        and not experience_entries
        and not project_entries
        and non_empty_lines
    ):
        fallback_bullets = _split_bullet_lines(
            [
                line
                for line in non_empty_lines[1:]
                if not EMAIL_PATTERN.search(line) and not PHONE_PATTERN.search(line)
            ]
        )
        if fallback_bullets:
            experience_entries = [
                {
                    "title": "Resume Highlights",
                    "company": "",
                    "dates": "",
                    "location": "",
                    "bullets": fallback_bullets[:8],
                }
            ]

    return {
        "contact": contact,
        "summary": summary_text,
        "verified_skills": verified_skills,
        "experience": experience_entries,
        "projects": project_entries,
        "education": education_entries,
        "certifications": certifications,
    }
