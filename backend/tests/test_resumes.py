import io
from pathlib import Path

import fitz

from app.models.resume import Resume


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


def _build_valid_pdf_bytes(text: str = "Python Flask TypeScript React SQL") -> bytes:
    doc = fitz.open()
    page = doc.new_page()
    page.insert_text((72, 72), text)
    pdf_bytes = doc.tobytes()
    doc.close()
    return pdf_bytes


def _build_blank_pdf_bytes() -> bytes:
    doc = fitz.open()
    doc.new_page()
    pdf_bytes = doc.tobytes()
    doc.close()
    return pdf_bytes


def _build_scanned_image_pdf_bytes() -> bytes:
    # Create a tiny 10x10 PNG pixmap and embed it onto a PDF page without any text
    pix = fitz.Pixmap(fitz.csRGB, fitz.IRect(0, 0, 10, 10), False)
    pix.clear_with(200)
    img_bytes = pix.tobytes("png")

    doc = fitz.open()
    page = doc.new_page()
    page.insert_image(fitz.Rect(50, 50, 150, 150), stream=img_bytes)
    pdf_bytes = doc.tobytes()
    doc.close()
    return pdf_bytes


def test_upload_resume_success_and_text_extraction(client, app):
    headers = _register_and_login(client, "alice@example.com", "Alice")
    pdf_bytes = _build_valid_pdf_bytes("Senior Python Developer with Flask and MySQL experience")

    response = client.post(
        "/api/resumes/upload",
        headers=headers,
        data={"file": (io.BytesIO(pdf_bytes), "../../alice_resume.pdf")},
        content_type="multipart/form-data",
    )

    assert response.status_code == 201
    data = response.get_json()
    resume_data = data["resume"]
    assert resume_data["file_name"] == "alice_resume.pdf"
    assert resume_data["page_count"] == 1
    assert resume_data["file_size"] == len(pdf_bytes)
    assert resume_data["extraction_status"] == "extracted"
    assert "Senior Python Developer" in resume_data["extracted_text"]
    assert "stored_file_name" not in resume_data

    with app.app_context():
        saved = Resume.query.filter_by(id=resume_data["id"]).first()
        assert saved is not None
        assert saved.stored_file_name != "alice_resume.pdf"
        assert ".." not in saved.stored_file_name
        stored_path = Path(app.config["UPLOAD_FOLDER"]) / saved.stored_file_name
        assert stored_path.exists()
        assert stored_path.read_bytes() == pdf_bytes


def test_upload_requires_jwt(client):
    pdf_bytes = _build_valid_pdf_bytes()
    response = client.post(
        "/api/resumes/upload",
        data={"file": (io.BytesIO(pdf_bytes), "resume.pdf")},
        content_type="multipart/form-data",
    )
    assert response.status_code == 401


def test_upload_rejects_invalid_file_type_and_fake_pdf_signature(client):
    headers = _register_and_login(client, "alice@example.com")

    txt_resp = client.post(
        "/api/resumes/upload",
        headers=headers,
        data={"file": (io.BytesIO(b"plain text"), "resume.txt")},
        content_type="multipart/form-data",
    )
    assert txt_resp.status_code == 400
    assert "pdf" in txt_resp.get_json()["error"].lower()

    fake_pdf_resp = client.post(
        "/api/resumes/upload",
        headers=headers,
        data={"file": (io.BytesIO(b"MZ_NOT_A_PDF"), "resume.pdf")},
        content_type="multipart/form-data",
    )
    assert fake_pdf_resp.status_code == 400
    assert "not a valid pdf" in fake_pdf_resp.get_json()["error"].lower()


def test_upload_rejects_oversized_file(client, app):
    headers = _register_and_login(client, "alice@example.com")
    oversized_bytes = b"%PDF-1.4\n" + (b"0" * (app.config["MAX_CONTENT_LENGTH"] + 1024))

    response = client.post(
        "/api/resumes/upload",
        headers=headers,
        data={"file": (io.BytesIO(oversized_bytes), "huge.pdf")},
        content_type="multipart/form-data",
    )
    assert response.status_code == 413
    assert "5 mb" in response.get_json()["error"].lower()


def test_upload_rejects_corrupted_pdf(client):
    headers = _register_and_login(client, "alice@example.com")
    corrupted = b"%PDF-1.4\n%%%%corrupted-body-without-valid-xref"

    response = client.post(
        "/api/resumes/upload",
        headers=headers,
        data={"file": (io.BytesIO(corrupted), "broken.pdf")},
        content_type="multipart/form-data",
    )
    assert response.status_code == 400
    assert "corrupted" in response.get_json()["error"].lower()


def test_upload_rejects_empty_pdf_and_handles_scanned_pdf(client):
    headers = _register_and_login(client, "alice@example.com")

    zero_byte_resp = client.post(
        "/api/resumes/upload",
        headers=headers,
        data={"file": (io.BytesIO(b""), "zero.pdf")},
        content_type="multipart/form-data",
    )
    assert zero_byte_resp.status_code == 400

    blank_pdf_resp = client.post(
        "/api/resumes/upload",
        headers=headers,
        data={"file": (io.BytesIO(_build_blank_pdf_bytes()), "blank.pdf")},
        content_type="multipart/form-data",
    )
    assert blank_pdf_resp.status_code == 400
    assert "empty" in blank_pdf_resp.get_json()["error"].lower()

    scanned_resp = client.post(
        "/api/resumes/upload",
        headers=headers,
        data={"file": (io.BytesIO(_build_scanned_image_pdf_bytes()), "scanned.pdf")},
        content_type="multipart/form-data",
    )
    assert scanned_resp.status_code == 201
    scanned_data = scanned_resp.get_json()
    assert scanned_data["resume"]["extraction_status"] == "scanned_no_text"
    assert "ocr" in scanned_data["message"].lower()


def test_list_get_metadata_and_get_text(client):
    headers = _register_and_login(client, "alice@example.com")
    pdf_bytes = _build_valid_pdf_bytes("React TypeScript Vitest")

    upload_resp = client.post(
        "/api/resumes/upload",
        headers=headers,
        data={"file": (io.BytesIO(pdf_bytes), "frontend_cv.pdf")},
        content_type="multipart/form-data",
    )
    resume_id = upload_resp.get_json()["resume"]["id"]

    list_resp = client.get("/api/resumes", headers=headers)
    assert list_resp.status_code == 200
    resumes = list_resp.get_json()["resumes"]
    assert len(resumes) == 1
    assert resumes[0]["file_name"] == "frontend_cv.pdf"
    assert "extracted_text" not in resumes[0]

    meta_resp = client.get(f"/api/resumes/{resume_id}", headers=headers)
    assert meta_resp.status_code == 200
    assert meta_resp.get_json()["resume"]["id"] == resume_id

    text_resp = client.get(f"/api/resumes/{resume_id}/text", headers=headers)
    assert text_resp.status_code == 200
    assert "React TypeScript Vitest" in text_resp.get_json()["extracted_text"]


def test_resume_ownership_protection_and_missing_id(client):
    alice_headers = _register_and_login(client, "alice@example.com", "Alice")
    bob_headers = _register_and_login(client, "bob@example.com", "Bob")

    upload_resp = client.post(
        "/api/resumes/upload",
        headers=alice_headers,
        data={"file": (io.BytesIO(_build_valid_pdf_bytes("Private Alice CV")), "alice.pdf")},
        content_type="multipart/form-data",
    )
    resume_id = upload_resp.get_json()["resume"]["id"]

    # Bob should not see Alice's resume in his list
    bob_list = client.get("/api/resumes", headers=bob_headers)
    assert bob_list.status_code == 200
    assert bob_list.get_json()["resumes"] == []

    # Bob cannot access metadata, text, or delete Alice's resume
    assert client.get(f"/api/resumes/{resume_id}", headers=bob_headers).status_code == 403
    assert client.get(f"/api/resumes/{resume_id}/text", headers=bob_headers).status_code == 403
    assert client.delete(f"/api/resumes/{resume_id}", headers=bob_headers).status_code == 403

    # Missing resume ID returns 404
    assert client.get("/api/resumes/999999", headers=alice_headers).status_code == 404
    assert client.get("/api/resumes/999999/text", headers=alice_headers).status_code == 404
    assert client.delete("/api/resumes/999999", headers=alice_headers).status_code == 404


def test_delete_resume_removes_db_record_and_file_from_disk(client, app):
    headers = _register_and_login(client, "alice@example.com")
    upload_resp = client.post(
        "/api/resumes/upload",
        headers=headers,
        data={"file": (io.BytesIO(_build_valid_pdf_bytes("To Delete")), "delete_me.pdf")},
        content_type="multipart/form-data",
    )
    resume_id = upload_resp.get_json()["resume"]["id"]

    with app.app_context():
        saved = Resume.query.filter_by(id=resume_id).first()
        assert saved is not None
        stored_path = Path(app.config["UPLOAD_FOLDER"]) / saved.stored_file_name
        assert stored_path.exists()

    delete_resp = client.delete(f"/api/resumes/{resume_id}", headers=headers)
    assert delete_resp.status_code == 200

    with app.app_context():
        assert Resume.query.filter_by(id=resume_id).first() is None
        assert not stored_path.exists()
