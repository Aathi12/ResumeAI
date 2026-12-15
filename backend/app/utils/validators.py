import re

EMAIL_REGEX = re.compile(r"^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$")
MIN_PASSWORD_LENGTH = 8
MAX_PASSWORD_LENGTH = 128
MIN_NAME_LENGTH = 2
MAX_NAME_LENGTH = 120


def normalize_email(email: str) -> str:
    """Normalize email addresses by trimming whitespace and lowercasing."""
    return email.strip().lower()


def validate_email(email: object) -> tuple[bool, str | None]:
    """Validate email presence and format."""
    if not isinstance(email, str) or not email.strip():
        return False, "Email is required."
    cleaned = email.strip()
    if len(cleaned) > 255:
        return False, "Email must be 255 characters or fewer."
    if not EMAIL_REGEX.match(cleaned):
        return False, "Please provide a valid email address."
    return True, None


def validate_name(name: object) -> tuple[bool, str | None]:
    """Validate user display name."""
    if not isinstance(name, str) or not name.strip():
        return False, "Name is required."
    cleaned = name.strip()
    if len(cleaned) < MIN_NAME_LENGTH:
        return False, f"Name must be at least {MIN_NAME_LENGTH} characters long."
    if len(cleaned) > MAX_NAME_LENGTH:
        return False, f"Name must be {MAX_NAME_LENGTH} characters or fewer."
    return True, None


def validate_password(password: object) -> tuple[bool, str | None]:
    """Validate password strength rules for registration."""
    if not isinstance(password, str) or not password:
        return False, "Password is required."
    if len(password) < MIN_PASSWORD_LENGTH:
        return False, f"Password must be at least {MIN_PASSWORD_LENGTH} characters long."
    if len(password) > MAX_PASSWORD_LENGTH:
        return False, f"Password must be {MAX_PASSWORD_LENGTH} characters or fewer."
    return True, None


MAX_JOB_TITLE_LENGTH = 160
MAX_COMPANY_NAME_LENGTH = 160
MAX_JOB_LOCATION_LENGTH = 160
MAX_JOB_META_LENGTH = 80
MAX_JOB_DESCRIPTION_LENGTH = 30000


def validate_job_payload(data: dict) -> tuple[dict[str, str] | None, dict[str, str]]:
    """Validate and normalize job description create/update payload."""
    errors: dict[str, str] = {}

    job_title = data.get("job_title")
    if not isinstance(job_title, str) or not job_title.strip():
        errors["job_title"] = "Job title is required."
    elif len(job_title.strip()) > MAX_JOB_TITLE_LENGTH:
        errors["job_title"] = f"Job title must be {MAX_JOB_TITLE_LENGTH} characters or fewer."

    company_name = data.get("company_name")
    if not isinstance(company_name, str) or not company_name.strip():
        errors["company_name"] = "Company name is required."
    elif len(company_name.strip()) > MAX_COMPANY_NAME_LENGTH:
        errors["company_name"] = f"Company name must be {MAX_COMPANY_NAME_LENGTH} characters or fewer."

    description = data.get("description")
    if not isinstance(description, str) or not description.strip():
        errors["description"] = "Job description is required."
    elif len(description.strip()) > MAX_JOB_DESCRIPTION_LENGTH:
        errors["description"] = (
            f"Job description must be {MAX_JOB_DESCRIPTION_LENGTH:,} characters or fewer."
        )

    location = data.get("location", "")
    if location is None:
        location = ""
    if not isinstance(location, str):
        errors["location"] = "Location must be a text value."
    elif len(location.strip()) > MAX_JOB_LOCATION_LENGTH:
        errors["location"] = f"Location must be {MAX_JOB_LOCATION_LENGTH} characters or fewer."

    employment_type = data.get("employment_type", "")
    if employment_type is None:
        employment_type = ""
    if not isinstance(employment_type, str):
        errors["employment_type"] = "Employment type must be a text value."
    elif len(employment_type.strip()) > MAX_JOB_META_LENGTH:
        errors["employment_type"] = (
            f"Employment type must be {MAX_JOB_META_LENGTH} characters or fewer."
        )

    experience_level = data.get("experience_level", "")
    if experience_level is None:
        experience_level = ""
    if not isinstance(experience_level, str):
        errors["experience_level"] = "Experience level must be a text value."
    elif len(experience_level.strip()) > MAX_JOB_META_LENGTH:
        errors["experience_level"] = (
            f"Experience level must be {MAX_JOB_META_LENGTH} characters or fewer."
        )

    if errors:
        return None, errors

    cleaned = {
        "job_title": job_title.strip(),
        "company_name": company_name.strip(),
        "description": description.strip(),
        "location": location.strip(),
        "employment_type": employment_type.strip(),
        "experience_level": experience_level.strip(),
    }
    return cleaned, {}
