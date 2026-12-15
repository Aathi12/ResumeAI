import json
import re
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

from sklearn.feature_extraction.text import ENGLISH_STOP_WORDS, TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

SKILLS_DICTIONARY_PATH = Path(__file__).resolve().parent / "skills_dictionary.json"

SKILL_WEIGHT = 0.50
KEYWORD_WEIGHT = 0.30
SIMILARITY_WEIGHT = 0.20

ESTIMATE_DISCLAIMER = (
    "This score is an estimate based on resume and job description content. "
    "It does not guarantee ATS acceptance or interview selection."
)

EXTRA_KEYWORD_STOPWORDS = {
    "role",
    "job",
    "work",
    "working",
    "year",
    "years",
    "experience",
    "experienced",
    "required",
    "requirements",
    "preferred",
    "responsibilities",
    "responsibility",
    "ability",
    "strong",
    "good",
    "excellent",
    "candidate",
    "looking",
    "seeking",
    "including",
    "using",
    "used",
    "knowledge",
    "skills",
    "skill",
    "team",
    "teams",
    "company",
    "position",
    "opportunity",
    "build",
    "building",
}


@dataclass(frozen=True)
class SkillEntry:
    name: str
    category: str
    patterns: tuple[re.Pattern[str], ...]


@dataclass(frozen=True)
class AnalysisComputationResult:
    overall_score: float
    skill_match_score: float
    keyword_match_score: float
    similarity_score: float
    matched_skills: list[str]
    missing_skills: list[str]
    recommendations: list[str]


def _normalize_text(text: str) -> str:
    """Normalize text to lowercase with collapsed whitespace."""
    if not text:
        return ""
    return re.sub(r"\s+", " ", text.lower()).strip()


def _compile_alias_pattern(alias: str) -> re.Pattern[str]:
    escaped = re.escape(alias.lower().strip())
    return re.compile(rf"(?<![a-z0-9_+#]){escaped}(?![a-z0-9_+#])")


@lru_cache(maxsize=1)
def load_skill_entries() -> tuple[SkillEntry, ...]:
    """Load and compile the configurable skill dictionary."""
    raw_data = json.loads(SKILLS_DICTIONARY_PATH.read_text(encoding="utf-8"))
    entries: list[SkillEntry] = []
    for category, items in raw_data.items():
        for item in items:
            aliases = item.get("aliases") or [item["name"]]
            patterns = tuple(_compile_alias_pattern(alias) for alias in aliases)
            entries.append(
                SkillEntry(
                    name=item["name"],
                    category=category,
                    patterns=patterns,
                )
            )
    return tuple(entries)


def extract_skills(text: str) -> list[str]:
    """Extract deduplicated canonical skills present in the provided text."""
    normalized = _normalize_text(text)
    if not normalized:
        return []

    detected: list[str] = []
    seen: set[str] = set()
    for entry in load_skill_entries():
        if entry.name in seen:
            continue
        if any(pattern.search(normalized) for pattern in entry.patterns):
            seen.add(entry.name)
            detected.append(entry.name)
    return detected


def extract_keywords(text: str) -> list[str]:
    """Extract meaningful deduplicated tokens from text, excluding stop words."""
    normalized = _normalize_text(text)
    if not normalized:
        return []

    raw_tokens = re.findall(r"[a-z0-9][a-z0-9+#.-]*", normalized)
    keywords: list[str] = []
    seen: set[str] = set()

    for token in raw_tokens:
        cleaned = token.strip(".-")
        if not cleaned or cleaned.isdigit():
            continue
        if len(cleaned) < 2 and cleaned != "c":
            continue
        if cleaned in ENGLISH_STOP_WORDS or cleaned in EXTRA_KEYWORD_STOPWORDS:
            continue
        if cleaned not in seen:
            seen.add(cleaned)
            keywords.append(cleaned)

    return keywords


def compute_tfidf_similarity(resume_text: str, job_description_text: str) -> float:
    """Compute cosine similarity (0-100) using Scikit-learn TF-IDF vectorization."""
    if not resume_text.strip() or not job_description_text.strip():
        return 0.0

    try:
        vectorizer = TfidfVectorizer(
            lowercase=True,
            stop_words="english",
            token_pattern=r"(?u)\b[a-zA-Z0-9_+#.-]{2,}\b",
        )
        matrix = vectorizer.fit_transform([resume_text, job_description_text])
        similarity = float(cosine_similarity(matrix[0:1], matrix[1:2])[0][0])
    except ValueError:
        return 0.0

    clamped = max(0.0, min(1.0, similarity))
    return round(clamped * 100.0, 2)


def generate_recommendations(
    resume_text: str,
    job_description_text: str,
    matched_skills: list[str],
    missing_skills: list[str],
    keyword_match_score: float,
    overall_score: float,
) -> list[str]:
    """Generate honest, actionable resume improvement suggestions."""
    recommendations: list[str] = []
    normalized_resume = _normalize_text(resume_text)

    if not normalized_resume:
        return [
            "No readable text was found in the selected resume. Upload a text-based PDF resume so skills and keywords can be analyzed."
        ]

    if not _normalize_text(job_description_text):
        return [
            "The selected job description has no readable text. Add detailed role requirements to evaluate alignment."
        ]

    if missing_skills:
        highlighted = ", ".join(missing_skills[:5])
        suffix = f" (and {len(missing_skills) - 5} more)" if len(missing_skills) > 5 else ""
        recommendations.append(
            f"Skills listed in the job description not detected in your resume: {highlighted}{suffix}. "
            "Add them only if you genuinely have hands-on experience with them."
        )
        recommendations.append(
            f"Consider highlighting real projects, coursework, or work deliverables that demonstrate {missing_skills[0]} if applicable to your background."
        )

    if keyword_match_score < 60.0:
        recommendations.append(
            "Incorporate relevant technical terminology and phrasing from the job description naturally where it accurately describes your work."
        )

    has_quantified_metrics = bool(
        re.search(r"\b\d+(?:\.\d+)?%|\b\d+\+\b|\b\d+\s*(?:users|requests|ms|seconds|hours|days|projects|apis)\b", normalized_resume)
    )
    if not has_quantified_metrics:
        recommendations.append(
            "Quantify accomplishments with concrete outcomes (such as performance gains, test coverage, or scale) to strengthen your experience bullets."
        )

    section_cues = ("experience", "projects", "skills", "education")
    missing_sections = [sec for sec in section_cues if sec not in normalized_resume]
    if len(missing_sections) >= 2:
        recommendations.append(
            "Improve resume clarity and structure by organizing distinct Skills, Experience, Projects, and Education sections."
        )

    if overall_score >= 75.0 and not missing_skills and matched_skills:
        recommendations.append(
            "Strong foundational skill alignment detected. Tailor your top summary and project bullet points to emphasize the role's primary responsibilities."
        )

    if not recommendations:
        recommendations.append(
            "Tailor your bullet points to foreground your most relevant matched skills and concrete project outcomes for this role."
        )

    return recommendations


def analyze_resume_against_job(
    resume_text: str,
    job_description_text: str,
) -> AnalysisComputationResult:
    """Evaluate a resume against a job description using transparent weighted scoring."""
    safe_resume = resume_text or ""
    safe_job = job_description_text or ""

    job_skills = extract_skills(safe_job)
    resume_skills_set = set(extract_skills(safe_resume))

    matched_skills = [skill for skill in job_skills if skill in resume_skills_set]
    missing_skills = [skill for skill in job_skills if skill not in resume_skills_set]

    if not safe_resume.strip() or not job_skills:
        skill_match_score = 0.0
    else:
        skill_match_score = round((len(matched_skills) / len(job_skills)) * 100.0, 2)

    job_keywords = extract_keywords(safe_job)
    resume_keywords_set = set(extract_keywords(safe_resume))

    if not safe_resume.strip() or not job_keywords:
        keyword_match_score = 0.0
    else:
        matched_kw_count = sum(1 for kw in job_keywords if kw in resume_keywords_set)
        keyword_match_score = round((matched_kw_count / len(job_keywords)) * 100.0, 2)

    similarity_score = compute_tfidf_similarity(safe_resume, safe_job)

    raw_overall = (
        (skill_match_score * SKILL_WEIGHT)
        + (keyword_match_score * KEYWORD_WEIGHT)
        + (similarity_score * SIMILARITY_WEIGHT)
    )
    overall_score = round(max(0.0, min(100.0, raw_overall)), 2)

    recommendations = generate_recommendations(
        resume_text=safe_resume,
        job_description_text=safe_job,
        matched_skills=matched_skills,
        missing_skills=missing_skills,
        keyword_match_score=keyword_match_score,
        overall_score=overall_score,
    )

    return AnalysisComputationResult(
        overall_score=overall_score,
        skill_match_score=max(0.0, min(100.0, skill_match_score)),
        keyword_match_score=max(0.0, min(100.0, keyword_match_score)),
        similarity_score=max(0.0, min(100.0, similarity_score)),
        matched_skills=matched_skills,
        missing_skills=missing_skills,
        recommendations=recommendations,
    )
