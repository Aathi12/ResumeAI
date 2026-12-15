import io

import fitz

from app.models.job_description import JobDescription
from app.models.resume import Resume
from app.models.resume_analysis import ResumeAnalysis
from app.services.analysis_service import (
    analyze_resume_against_job,
    extract_skills,
)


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


def _upload_pdf_resume(client, headers, text: str, filename: str = "resume.pdf") -> int:
    doc = fitz.open()
    page = doc.new_page()
    page.insert_text((72, 72), text)
    pdf_bytes = doc.tobytes()
    doc.close()

    resp = client.post(
        "/api/resumes/upload",
        headers=headers,
        data={"file": (io.BytesIO(pdf_bytes), filename)},
        content_type="multipart/form-data",
    )
    assert resp.status_code == 201
    return resp.get_json()["resume"]["id"]


def _create_job(client, headers, **overrides) -> int:
    payload = {
        "job_title": "Full Stack Python Engineer",
        "company_name": "ResumeAI Corp",
        "location": "Remote",
        "employment_type": "Full-time",
        "experience_level": "Mid-level",
        "description": (
            "We need a developer with Python, Flask, SQL, React, TypeScript, "
            "Docker, and Git experience to build REST API web applications."
        ),
    }
    payload.update(overrides)
    resp = client.post("/api/jobs", headers=headers, json=payload)
    assert resp.status_code == 201
    return resp.get_json()["job"]["id"]


def test_skill_extraction_avoids_false_partial_matches():
    text = "Built React and CSS interfaces with JavaScript, MySQL, and GitHub."
    skills = extract_skills(text)

    assert "React" in skills
    assert "CSS" in skills
    assert "JavaScript" in skills
    assert "MySQL" in skills
    assert "GitHub" in skills

    # Must NOT produce misleading partial matches
    assert "C" not in skills
    assert "Java" not in skills
    assert "SQL" not in skills
    assert "Git" not in skills


def test_analysis_service_weighted_formula_and_bounds():
    resume_text = (
        "Experience: Built REST API services using Python, Flask, MySQL, and Git. "
        "Improved response latency by 35% across 10000 users."
    )
    job_text = (
        "Looking for Python, Flask, React, TypeScript, MySQL, Docker, and Git "
        "to develop scalable REST API services."
    )

    result = analyze_resume_against_job(resume_text, job_text)

    assert 0.0 <= result.skill_match_score <= 100.0
    assert 0.0 <= result.keyword_match_score <= 100.0
    assert 0.0 <= result.similarity_score <= 100.0
    assert 0.0 <= result.overall_score <= 100.0

    expected_overall = round(
        (result.skill_match_score * 0.50)
        + (result.keyword_match_score * 0.30)
        + (result.similarity_score * 0.20),
        2,
    )
    assert result.overall_score == expected_overall

    assert set(result.matched_skills) == {"Python", "Flask", "REST API", "MySQL", "Git"}
    assert set(result.missing_skills) == {"React", "TypeScript", "Docker"}
    assert any("React" in rec for rec in result.recommendations)


def test_analysis_service_handles_empty_inputs_gracefully():
    empty_resume = analyze_resume_against_job("", "Requires Python, Flask, SQL.")
    assert empty_resume.overall_score == 0.0
    assert empty_resume.skill_match_score == 0.0
    assert empty_resume.keyword_match_score == 0.0
    assert empty_resume.similarity_score == 0.0
    assert empty_resume.matched_skills == []
    assert set(empty_resume.missing_skills) == {"Python", "Flask", "SQL"}
    assert len(empty_resume.recommendations) >= 1

    empty_job = analyze_resume_against_job("Python Flask SQL", "")
    assert empty_job.overall_score == 0.0
    assert empty_job.skill_match_score == 0.0
    assert empty_job.keyword_match_score == 0.0
    assert empty_job.similarity_score == 0.0
    assert len(empty_job.recommendations) >= 1


def test_analyze_endpoint_success_and_persists_record(client, app):
    headers = _register_and_login(client, "alice@example.com", "Alice")
    resume_id = _upload_pdf_resume(
        client,
        headers,
        "Python Flask React TypeScript SQL Docker Git REST API developer.",
        filename="alice_fullstack.pdf",
    )
    job_id = _create_job(client, headers)

    resp = client.post(
        "/api/analysis/analyze",
        headers=headers,
        json={"resume_id": resume_id, "job_description_id": job_id},
    )
    assert resp.status_code == 201
    analysis = resp.get_json()["analysis"]

    assert analysis["resume_id"] == resume_id
    assert analysis["job_description_id"] == job_id
    assert analysis["resume_file_name"] == "alice_fullstack.pdf"
    assert analysis["job_title"] == "Full Stack Python Engineer"
    assert analysis["company_name"] == "ResumeAI Corp"
    assert 0.0 <= analysis["overall_score"] <= 100.0
    assert "Python" in analysis["matched_skills"]
    assert analysis["missing_skills"] == []
    assert "does not guarantee ATS acceptance" in analysis["disclaimer"]

    with app.app_context():
        saved = ResumeAnalysis.query.filter_by(id=analysis["id"]).first()
        assert saved is not None
        assert saved.overall_score == analysis["overall_score"]


def test_analyze_endpoint_validation_and_missing_resources(client):
    headers = _register_and_login(client, "alice@example.com")

    assert client.post("/api/analysis/analyze", headers=headers, json={}).status_code == 400
    assert (
        client.post(
            "/api/analysis/analyze",
            headers=headers,
            json={"resume_id": True, "job_description_id": "abc"},
        ).status_code
        == 400
    )

    job_id = _create_job(client, headers)
    missing_resume = client.post(
        "/api/analysis/analyze",
        headers=headers,
        json={"resume_id": 99999, "job_description_id": job_id},
    )
    assert missing_resume.status_code == 404

    resume_id = _upload_pdf_resume(client, headers, "Python Flask developer")
    missing_job = client.post(
        "/api/analysis/analyze",
        headers=headers,
        json={"resume_id": resume_id, "job_description_id": 99999},
    )
    assert missing_job.status_code == 404


def test_analyze_handles_empty_extracted_text_in_db(client, app):
    headers = _register_and_login(client, "alice@example.com")
    job_id = _create_job(client, headers)

    with app.app_context():
        from app.extensions import db
        from app.models.user import User

        user = User.query.filter_by(email="alice@example.com").first()
        scanned_resume = Resume(
            user_id=user.id,
            file_name="scanned_only.pdf",
            stored_file_name="a" * 32 + ".pdf",
            extracted_text="",
            file_size=1024,
            page_count=1,
        )
        db.session.add(scanned_resume)
        db.session.commit()
        resume_id = scanned_resume.id

    resp = client.post(
        "/api/analysis/analyze",
        headers=headers,
        json={"resume_id": resume_id, "job_description_id": job_id},
    )
    assert resp.status_code == 201
    analysis = resp.get_json()["analysis"]
    assert analysis["overall_score"] == 0.0
    assert any("No readable text" in rec for rec in analysis["recommendations"])


def test_analysis_requires_authentication(client):
    assert (
        client.post(
            "/api/analysis/analyze",
            json={"resume_id": 1, "job_description_id": 1},
        ).status_code
        == 401
    )
    assert client.get("/api/analysis").status_code == 401
    assert client.get("/api/analysis/1").status_code == 401
    assert client.delete("/api/analysis/1").status_code == 401


def test_analysis_ownership_protection_across_all_endpoints(client):
    alice_headers = _register_and_login(client, "alice@example.com", "Alice")
    bob_headers = _register_and_login(client, "bob@example.com", "Bob")

    alice_resume_id = _upload_pdf_resume(client, alice_headers, "Python Flask MySQL")
    alice_job_id = _create_job(client, alice_headers)

    bob_resume_id = _upload_pdf_resume(client, bob_headers, "React TypeScript")
    bob_job_id = _create_job(client, bob_headers)

    # Bob cannot analyze Alice's resume with Bob's job
    assert (
        client.post(
            "/api/analysis/analyze",
            headers=bob_headers,
            json={"resume_id": alice_resume_id, "job_description_id": bob_job_id},
        ).status_code
        == 403
    )
    # Bob cannot analyze Bob's resume with Alice's job
    assert (
        client.post(
            "/api/analysis/analyze",
            headers=bob_headers,
            json={"resume_id": bob_resume_id, "job_description_id": alice_job_id},
        ).status_code
        == 403
    )

    # Alice creates a valid analysis
    alice_analysis = client.post(
        "/api/analysis/analyze",
        headers=alice_headers,
        json={"resume_id": alice_resume_id, "job_description_id": alice_job_id},
    ).get_json()["analysis"]
    aid = alice_analysis["id"]

    # Bob's history does not include Alice's analysis
    bob_history = client.get("/api/analysis", headers=bob_headers)
    assert bob_history.status_code == 200
    assert bob_history.get_json()["analyses"] == []

    # Bob cannot view or delete Alice's analysis
    assert client.get(f"/api/analysis/{aid}", headers=bob_headers).status_code == 403
    assert client.delete(f"/api/analysis/{aid}", headers=bob_headers).status_code == 403

    # Alice can list (newest first), get details, and delete
    alice_history = client.get("/api/analysis", headers=alice_headers)
    assert alice_history.status_code == 200
    assert len(alice_history.get_json()["analyses"]) == 1

    assert client.get(f"/api/analysis/{aid}", headers=alice_headers).status_code == 200
    assert client.delete(f"/api/analysis/{aid}", headers=alice_headers).status_code == 200
    assert client.get(f"/api/analysis/{aid}", headers=alice_headers).status_code == 404
