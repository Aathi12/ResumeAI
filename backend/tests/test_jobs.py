from app.models.job_description import JobDescription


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


def _sample_job_payload(**overrides):
    payload = {
        "job_title": "Senior Python Backend Engineer",
        "company_name": "Acme Cloud",
        "location": "Remote",
        "employment_type": "Full-time",
        "experience_level": "Senior",
        "description": "Build scalable REST APIs with Python, Flask, SQLAlchemy, and MySQL.",
    }
    payload.update(overrides)
    return payload


def test_create_job_success_and_persists_in_db(client, app):
    headers = _register_and_login(client, "alice@example.com", "Alice")

    response = client.post("/api/jobs", headers=headers, json=_sample_job_payload())

    assert response.status_code == 201
    data = response.get_json()
    job = data["job"]
    assert job["job_title"] == "Senior Python Backend Engineer"
    assert job["company_name"] == "Acme Cloud"
    assert job["location"] == "Remote"
    assert job["employment_type"] == "Full-time"
    assert job["experience_level"] == "Senior"

    with app.app_context():
        saved = JobDescription.query.filter_by(id=job["id"]).first()
        assert saved is not None
        assert saved.job_title == "Senior Python Backend Engineer"


def test_create_job_missing_required_fields(client):
    headers = _register_and_login(client, "alice@example.com")

    response = client.post("/api/jobs", headers=headers, json={"location": "Remote"})

    assert response.status_code == 400
    data = response.get_json()
    assert data["error"] == "Validation failed."
    assert "job_title" in data["fields"]
    assert "company_name" in data["fields"]
    assert "description" in data["fields"]


def test_create_job_empty_description_and_invalid_input(client):
    headers = _register_and_login(client, "alice@example.com")

    empty_desc = client.post(
        "/api/jobs",
        headers=headers,
        json=_sample_job_payload(description="   "),
    )
    assert empty_desc.status_code == 400
    assert "description" in empty_desc.get_json()["fields"]

    invalid_json = client.post(
        "/api/jobs",
        headers=headers,
        data="not-json",
        content_type="application/json",
    )
    assert invalid_json.status_code == 400

    wrong_types = client.post(
        "/api/jobs",
        headers=headers,
        json=_sample_job_payload(job_title=12345, location=["Remote"]),
    )
    assert wrong_types.status_code == 400
    fields = wrong_types.get_json()["fields"]
    assert "job_title" in fields
    assert "location" in fields


def test_create_job_description_too_long(client):
    headers = _register_and_login(client, "alice@example.com")
    oversized_desc = "a" * 30001

    response = client.post(
        "/api/jobs",
        headers=headers,
        json=_sample_job_payload(description=oversized_desc),
    )

    assert response.status_code == 400
    assert "30,000" in response.get_json()["fields"]["description"]


def test_list_and_retrieve_job_descriptions(client):
    headers = _register_and_login(client, "alice@example.com")

    first = client.post(
        "/api/jobs",
        headers=headers,
        json=_sample_job_payload(job_title="Python Developer", company_name="Alpha"),
    ).get_json()["job"]
    client.post(
        "/api/jobs",
        headers=headers,
        json=_sample_job_payload(job_title="Frontend Engineer", company_name="Beta"),
    )

    list_resp = client.get("/api/jobs", headers=headers)
    assert list_resp.status_code == 200
    assert len(list_resp.get_json()["jobs"]) == 2

    search_resp = client.get("/api/jobs?q=Frontend", headers=headers)
    assert search_resp.status_code == 200
    assert len(search_resp.get_json()["jobs"]) == 1
    assert search_resp.get_json()["jobs"][0]["job_title"] == "Frontend Engineer"

    get_resp = client.get(f"/api/jobs/{first['id']}", headers=headers)
    assert get_resp.status_code == 200
    assert get_resp.get_json()["job"]["company_name"] == "Alpha"

    missing_resp = client.get("/api/jobs/999999", headers=headers)
    assert missing_resp.status_code == 404


def test_update_and_delete_job_description(client, app):
    headers = _register_and_login(client, "alice@example.com")
    created = client.post("/api/jobs", headers=headers, json=_sample_job_payload()).get_json()["job"]
    job_id = created["id"]

    update_resp = client.put(
        f"/api/jobs/{job_id}",
        headers=headers,
        json=_sample_job_payload(
            job_title="Staff Python Engineer",
            company_name="Acme Global",
            location="Hybrid",
        ),
    )
    assert update_resp.status_code == 200
    updated_job = update_resp.get_json()["job"]
    assert updated_job["job_title"] == "Staff Python Engineer"
    assert updated_job["company_name"] == "Acme Global"
    assert updated_job["location"] == "Hybrid"

    delete_resp = client.delete(f"/api/jobs/{job_id}", headers=headers)
    assert delete_resp.status_code == 200

    with app.app_context():
        assert JobDescription.query.filter_by(id=job_id).first() is None


def test_jobs_require_authentication(client):
    assert client.post("/api/jobs", json=_sample_job_payload()).status_code == 401
    assert client.get("/api/jobs").status_code == 401
    assert client.get("/api/jobs/1").status_code == 401
    assert client.put("/api/jobs/1", json=_sample_job_payload()).status_code == 401
    assert client.delete("/api/jobs/1").status_code == 401


def test_job_ownership_protection(client):
    alice_headers = _register_and_login(client, "alice@example.com", "Alice")
    bob_headers = _register_and_login(client, "bob@example.com", "Bob")

    alice_job = client.post(
        "/api/jobs",
        headers=alice_headers,
        json=_sample_job_payload(),
    ).get_json()["job"]
    job_id = alice_job["id"]

    bob_list = client.get("/api/jobs", headers=bob_headers)
    assert bob_list.status_code == 200
    assert bob_list.get_json()["jobs"] == []

    assert client.get(f"/api/jobs/{job_id}", headers=bob_headers).status_code == 403
    assert (
        client.put(
            f"/api/jobs/{job_id}",
            headers=bob_headers,
            json=_sample_job_payload(job_title="Hijacked"),
        ).status_code
        == 403
    )
    assert client.delete(f"/api/jobs/{job_id}", headers=bob_headers).status_code == 403
