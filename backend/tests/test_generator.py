from io import BytesIO

import fitz
from docx import Document

from app.extensions import db
from app.models.generated_resume import GeneratedResume
from app.models.job_description import JobDescription
from app.models.resume import Resume
from app.services.analysis_service import extract_skills
from app.services.resume_generator_service import generate_tailored_resume_payload

SAMPLE_RESUME_TEXT = """Jane Doe
jane.doe@example.com | +1 555-234-5678 | Austin, TX | https://github.com/janedoe

SUMMARY
Software engineer focused on Python web services and relational databases.

SKILLS
Python, Flask, SQL, MySQL, Docker, Git, Pytest

WORK EXPERIENCE
Backend Software Engineer | FinCore Inc | Jan 2022 - Present
- Responsible for building REST API endpoints in Flask serving 12000 daily requests.
- Worked on optimizing MySQL queries reducing average latency by 35%.

Junior Developer | WebStart LLC | Jun 2020 - Dec 2021
- Helped with automated testing using Pytest and Git workflows.

PROJECTS
LedgerSync | Python, Flask, MySQL | 2023
- Built an invoice reconciliation API with 95% test coverage.

EDUCATION
B.S. in Computer Science | University of Texas | 2016 - 2020 | GPA: 3.8

CERTIFICATIONS
AWS Certified Cloud Practitioner
"""

SAMPLE_JOB_DESCRIPTION = """
We are hiring a Senior Python Backend Engineer at StripeLabs.
Required skills: Python, Flask, MySQL, Docker, Kubernetes, GraphQL, Rust, Pytest.
Responsibilities include building scalable REST APIs, database performance tuning, and automated testing.
"""


def _register_and_login(client, email: str, name: str = "Test User") -> dict[str, str]:
    client.post(
        "/api/auth/register",
        json={"name": name, "email": email, "password": "SecurePassword123"},
    )
    resp = client.post(
        "/api/auth/login",
        json={"email": email, "password": "SecurePassword123"},
    )
    token = resp.get_json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def _seed_resume_and_job(app, user_email: str, client):
    headers = _register_and_login(client, user_email)
    me_id = client.get("/api/auth/me", headers=headers).get_json()["user"]["id"]

    with app.app_context():
        resume = Resume(
            user_id=me_id,
            file_name="jane_doe_cv.pdf",
            stored_file_name="a" * 32 + ".pdf" if user_email.startswith("a") else "b" * 32 + ".pdf",
            extracted_text=SAMPLE_RESUME_TEXT,
            file_size=4096,
            page_count=1,
        )
        job = JobDescription(
            user_id=me_id,
            job_title="Senior Python Backend Engineer",
            company_name="StripeLabs",
            description=SAMPLE_JOB_DESCRIPTION.strip(),
            location="Remote",
            employment_type="Full-time",
            experience_level="Senior",
        )
        db.session.add_all([resume, job])
        db.session.commit()
        return headers, me_id, resume.id, job.id


def test_generator_engine_preserves_identity_dates_and_never_fabricates_skills():
    result = generate_tailored_resume_payload(
        original_resume_text=SAMPLE_RESUME_TEXT,
        job_title="Senior Python Backend Engineer",
        company_name="StripeLabs",
        job_description_text=SAMPLE_JOB_DESCRIPTION,
    )

    structured = result["structured_content"]
    generated_text = result["generated_text"]

    # Identity, contact, education, and employment dates preserved accurately
    assert structured["contact"]["name"] == "Jane Doe"
    assert structured["contact"]["email"] == "jane.doe@example.com"
    assert structured["contact"]["phone"] == "+1 555-234-5678"
    assert structured["education"][0]["dates"] == "2016 - 2020"
    assert "University of Texas" in structured["education"][0]["institution"]
    assert structured["experience"][0]["dates"] == "Jan 2022 - Present"
    assert structured["experience"][1]["dates"] == "Jun 2020 - Dec 2021"
    assert structured["certifications"] == ["AWS Certified Cloud Practitioner"]

    # Missing target skills MUST NOT be invented in the generated resume
    for unpossessed in ("Kubernetes", "GraphQL", "Rust"):
        assert unpossessed in result["missing_skills"]
        assert unpossessed.lower() not in generated_text.lower()

    generated_skills = set(extract_skills(generated_text))
    assert not (generated_skills & {"Kubernetes", "GraphQL", "Rust"})

    # Rewritten summary and polished passive bullets preserve metrics
    assert "StripeLabs" in structured["summary"]
    assert "12000 daily requests" in generated_text
    assert "35%" in generated_text
    assert 0.0 <= result["ats_score"] <= 100.0


def test_generate_with_saved_and_pasted_jd_creates_separate_versions_and_preserves_original(
    app, client
):
    headers, _uid, resume_id, job_id = _seed_resume_and_job(app, "alice@example.com", client)

    # 1. Generate using saved job description
    resp1 = client.post(
        "/api/generator/generate",
        headers=headers,
        json={"resume_id": resume_id, "job_description_id": job_id},
    )
    assert resp1.status_code == 201
    gen1 = resp1.get_json()["generated_resume"]
    assert gen1["original_resume_id"] == resume_id
    assert gen1["job_description_id"] == job_id
    assert gen1["job_title"] == "Senior Python Backend Engineer"

    # 2. Generate a second separate version using pasted job description
    resp2 = client.post(
        "/api/generator/generate",
        headers=headers,
        json={
            "resume_id": resume_id,
            "job_title": "Flask API Specialist",
            "company_name": "CloudBank",
            "job_description": "Seeking Flask, SQL, MySQL, and Pytest developer for financial APIs.",
            "version_label": "CloudBank Flask Version",
        },
    )
    assert resp2.status_code == 201
    gen2 = resp2.get_json()["generated_resume"]
    assert gen2["id"] != gen1["id"]
    assert gen2["job_description_id"] is None
    assert gen2["version_label"] == "CloudBank Flask Version"

    # List returns both versions newest first
    list_resp = client.get("/api/generator", headers=headers)
    assert list_resp.status_code == 200
    assert list_resp.get_json()["total"] == 2

    # Original resume text remains 100% intact
    with app.app_context():
        original = db.session.get(Resume, resume_id)
        assert original is not None
        assert original.extracted_text == SAMPLE_RESUME_TEXT


def test_generate_rejects_empty_resume_and_invalid_payload(app, client):
    headers = _register_and_login(client, "empty@example.com")
    me_id = client.get("/api/auth/me", headers=headers).get_json()["user"]["id"]

    with app.app_context():
        scanned_resume = Resume(
            user_id=me_id,
            file_name="scanned.pdf",
            stored_file_name="c" * 32 + ".pdf",
            extracted_text="",
            file_size=1024,
            page_count=1,
        )
        db.session.add(scanned_resume)
        db.session.commit()
        scanned_id = scanned_resume.id

    resp_scanned = client.post(
        "/api/generator/generate",
        headers=headers,
        json={
            "resume_id": scanned_id,
            "job_title": "Engineer",
            "job_description": "Python and SQL",
        },
    )
    assert resp_scanned.status_code == 400
    assert "no extractable text" in resp_scanned.get_json()["error"].lower()

    resp_missing = client.post(
        "/api/generator/generate",
        headers=headers,
        json={"resume_id": scanned_id},
    )
    assert resp_missing.status_code == 400


def test_edit_generated_resume_updates_editable_fields_and_locks_identity_and_dates(app, client):
    headers, _uid, resume_id, job_id = _seed_resume_and_job(app, "editor@example.com", client)
    create_resp = client.post(
        "/api/generator/generate",
        headers=headers,
        json={"resume_id": resume_id, "job_description_id": job_id},
    )
    gen_id = create_resp.get_json()["generated_resume"]["id"]

    update_resp = client.put(
        f"/api/generator/{gen_id}",
        headers=headers,
        json={
            "version_label": "Tailored V2",
            "structured_content": {
                # Attempted modification of locked contact/education must be ignored
                "contact": {"name": "Fake Name", "email": "fake@evil.com"},
                "education": [{"degree": "PhD Fake", "institution": "Nowhere", "dates": "2099"}],
                "summary": "Backend engineer with Python, Flask, MySQL, and Docker delivery experience.",
                "skills": [{"category": "Target-Role Matched Skills", "items": ["Python", "Flask", "MySQL", "Docker"]}],
                "experience": [
                    {
                        "title": "Tampered Title",
                        "dates": "1990 - 2099",
                        "bullets": ["Engineered scalable Flask REST APIs serving 12000 daily requests."],
                    }
                ],
                "projects": [
                    {
                        "name": "Tampered Project",
                        "bullets": ["Developed LedgerSync invoice API in Python and MySQL with 95% test coverage."],
                    }
                ],
            },
        },
    )
    assert update_resp.status_code == 200
    updated = update_resp.get_json()["generated_resume"]
    assert updated["version_label"] == "Tailored V2"
    assert updated["structured_content"]["contact"]["name"] == "Jane Doe"
    assert updated["structured_content"]["education"][0]["dates"] == "2016 - 2020"
    assert updated["structured_content"]["experience"][0]["dates"] == "Jan 2022 - Present"
    assert (
        updated["structured_content"]["experience"][0]["bullets"][0]
        == "Engineered scalable Flask REST APIs serving 12000 daily requests."
    )


def test_export_pdf_and_docx_produce_valid_readable_documents(app, client):
    headers, _uid, resume_id, job_id = _seed_resume_and_job(app, "export@example.com", client)
    create_resp = client.post(
        "/api/generator/generate",
        headers=headers,
        json={"resume_id": resume_id, "job_description_id": job_id},
    )
    gen_id = create_resp.get_json()["generated_resume"]["id"]

    pdf_resp = client.get(f"/api/generator/{gen_id}/pdf", headers=headers)
    assert pdf_resp.status_code == 200
    assert pdf_resp.mimetype == "application/pdf"
    assert pdf_resp.data.startswith(b"%PDF-")
    assert "no-store" in (pdf_resp.headers.get("Cache-Control") or "")

    pdf_doc = fitz.open(stream=pdf_resp.data, filetype="pdf")
    pdf_text = "\n".join(page.get_text() for page in pdf_doc)
    pdf_doc.close()
    assert "Jane Doe" in pdf_text
    assert "PROFESSIONAL SUMMARY" in pdf_text

    docx_resp = client.get(f"/api/generator/{gen_id}/docx", headers=headers)
    assert docx_resp.status_code == 200
    assert docx_resp.mimetype == "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    assert "no-store" in (docx_resp.headers.get("Cache-Control") or "")

    docx_doc = Document(BytesIO(docx_resp.data))
    docx_text = "\n".join(p.text for p in docx_doc.paragraphs)
    assert "Jane Doe" in docx_text
    assert "PROFESSIONAL SUMMARY" in docx_text
    assert "FinCore Inc" in docx_text


def test_generator_auth_ownership_and_delete_preserves_original_resume(app, client):
    headers_a, _uid_a, resume_a_id, job_a_id = _seed_resume_and_job(app, "auser@example.com", client)
    headers_b, _uid_b, _resume_b_id, _job_b_id = _seed_resume_and_job(app, "buser@example.com", client)

    # Unauthenticated access rejected
    assert client.get("/api/generator").status_code == 401
    assert client.post("/api/generator/generate", json={}).status_code == 401

    create_resp = client.post(
        "/api/generator/generate",
        headers=headers_a,
        json={"resume_id": resume_a_id, "job_description_id": job_a_id},
    )
    gen_id = create_resp.get_json()["generated_resume"]["id"]

    # Cross-user access rejected with 403
    assert client.get(f"/api/generator/{gen_id}", headers=headers_b).status_code == 403
    assert client.put(f"/api/generator/{gen_id}", headers=headers_b, json={}).status_code == 403
    assert client.delete(f"/api/generator/{gen_id}", headers=headers_b).status_code == 403
    assert client.get(f"/api/generator/{gen_id}/pdf", headers=headers_b).status_code == 403
    assert client.get(f"/api/generator/{gen_id}/docx", headers=headers_b).status_code == 403
    assert (
        client.post(
            "/api/generator/generate",
            headers=headers_b,
            json={"resume_id": resume_a_id, "job_title": "X", "job_description": "Y"},
        ).status_code
        == 403
    )

    # Nonexistent returns 404
    assert client.get("/api/generator/999999", headers=headers_a).status_code == 404

    # Deleting generated version leaves original Resume intact
    del_resp = client.delete(f"/api/generator/{gen_id}", headers=headers_a)
    assert del_resp.status_code == 200

    with app.app_context():
        assert db.session.get(GeneratedResume, gen_id) is None
        assert db.session.get(Resume, resume_a_id) is not None
