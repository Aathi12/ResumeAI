import io

import fitz

from app.extensions import db
from app.models.resume_analysis import ResumeAnalysis
from app.models.user import User


def _register_and_login(client, email: str, name: str = "Test User") -> dict[str, str]:
    client.post(
        "/api/auth/register",
        json={"name": name, "email": email, "password": "SecurePassword123"},
    )
    login_resp = client.post(
        "/api/auth/login",
        json={"email": email, "password": "SecurePassword123"},
    )
    token = login_resp.get_json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def _create_full_analysis(client, headers) -> int:
    doc = fitz.open()
    page = doc.new_page()
    page.insert_text((72, 72), "Python Flask SQLAlchemy MySQL React Git developer.")
    pdf_bytes = doc.tobytes()
    doc.close()

    resume_resp = client.post(
        "/api/resumes/upload",
        headers=headers,
        data={"file": (io.BytesIO(pdf_bytes), "alice_cv.pdf")},
        content_type="multipart/form-data",
    )
    resume_id = resume_resp.get_json()["resume"]["id"]

    job_resp = client.post(
        "/api/jobs",
        headers=headers,
        json={
            "job_title": "Senior Backend & Cloud Engineer",
            "company_name": "Acme & Co.",
            "location": "Remote",
            "employment_type": "Full-time",
            "experience_level": "Senior",
            "description": "Python, Flask, MySQL, Docker, AWS, and TypeScript required.",
        },
    )
    job_id = job_resp.get_json()["job"]["id"]

    analyze_resp = client.post(
        "/api/analysis/analyze",
        headers=headers,
        json={"resume_id": resume_id, "job_description_id": job_id},
    )
    assert analyze_resp.status_code == 201
    return analyze_resp.get_json()["analysis"]["id"]


def test_download_pdf_report_success_and_content(client):
    headers = _register_and_login(client, "alice@example.com", "Alice")
    analysis_id = _create_full_analysis(client, headers)

    resp = client.get(f"/api/analysis/{analysis_id}/report", headers=headers)
    assert resp.status_code == 200
    assert resp.mimetype == "application/pdf"
    assert "attachment" in resp.headers.get("Content-Disposition", "")
    assert ".pdf" in resp.headers.get("Content-Disposition", "")
    assert resp.data.startswith(b"%PDF-")

    # Verify PDF opens cleanly with PyMuPDF and includes expected report text
    pdf_doc = fitz.open(stream=resp.data, filetype="pdf")
    try:
        assert pdf_doc.page_count >= 1
        full_text = "\n".join(page.get_text("text") for page in pdf_doc)
    finally:
        pdf_doc.close()

    assert "Resume Match Analysis Report" in full_text
    assert "ResumeAI" in full_text
    assert f"#{analysis_id}" in full_text
    assert "alice_cv.pdf" in full_text
    assert "Senior Backend & Cloud Engineer" in full_text
    assert "Acme & Co." in full_text
    assert "Full-time" in full_text
    assert "Senior" in full_text
    assert "does not guarantee ATS acceptance" in full_text


def test_pdf_report_requires_auth_and_enforces_ownership_and_404(client):
    alice_headers = _register_and_login(client, "alice@example.com", "Alice")
    bob_headers = _register_and_login(client, "bob@example.com", "Bob")
    analysis_id = _create_full_analysis(client, alice_headers)

    assert client.get(f"/api/analysis/{analysis_id}/report").status_code == 401
    assert client.get(f"/api/analysis/{analysis_id}/report", headers=bob_headers).status_code == 403
    assert client.get("/api/analysis/999999/report", headers=alice_headers).status_code == 404


def test_pdf_report_handles_empty_optional_fields_and_long_multipage_content(client, app):
    headers = _register_and_login(client, "alice@example.com", "Alice")

    with app.app_context():
        user = User.query.filter_by(email="alice@example.com").first()
        long_skills = [f"Skill_{i}_C++" for i in range(1, 65)]
        long_recs = [
            f"Recommendation {i}: Highlight verifiable engineering projects and measurable outcomes involving distributed systems, automated testing, and performance tuning without exaggerating claims."
            for i in range(1, 28)
        ]

        # Analysis with no linked job_description / resume and long lists
        analysis = ResumeAnalysis(
            user_id=user.id,
            resume_id=None,
            job_description_id=None,
            overall_score=64.25,
            skill_match_score=60.0,
            keyword_match_score=70.0,
            similarity_score=66.25,
            matched_skills=long_skills,
            missing_skills=[],
            recommendations=long_recs,
            resume_file_name="long_resume_<test>.pdf",
            job_title="Platform Engineer & Architect",
            company_name="Global Systems",
        )
        db.session.add(analysis)
        db.session.commit()
        aid = analysis.id

    resp = client.get(f"/api/analysis/{aid}/report", headers=headers)
    assert resp.status_code == 200
    assert resp.mimetype == "application/pdf"
    assert resp.data.startswith(b"%PDF-")

    pdf_doc = fitz.open(stream=resp.data, filetype="pdf")
    try:
        assert pdf_doc.page_count >= 2
        last_page_text = pdf_doc[-1].get_text("text")
        assert f"Page {pdf_doc.page_count} of {pdf_doc.page_count}" in last_page_text
    finally:
        pdf_doc.close()
