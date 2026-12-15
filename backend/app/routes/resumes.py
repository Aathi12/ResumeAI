from flask import Blueprint, current_app, jsonify, request
from flask_jwt_extended import jwt_required
from sqlalchemy.exc import SQLAlchemyError

from app.extensions import db, limiter
from app.models.resume import Resume
from app.services.pdf_service import (
    PDFValidationError,
    delete_pdf_from_disk,
    save_pdf_to_disk,
    validate_and_extract_pdf,
)
from app.utils.auth import get_current_user, verify_resource_ownership

resumes_bp = Blueprint("resumes", __name__)


def _get_authorized_resume(resume_id: int):
    """Fetch authenticated user and verify ownership of the target resume."""
    user = get_current_user()
    if user is None:
        return None, (jsonify({"error": "Authenticated user was not found."}), 401)

    resume = db.session.get(Resume, resume_id)
    if resume is None:
        return None, (jsonify({"error": "Resume not found."}), 404)

    if not verify_resource_ownership(resume.user_id, user.id):
        return None, (jsonify({"error": "You do not have permission to access this resume."}), 403)

    return resume, None


@resumes_bp.post("/upload")
@jwt_required()
@limiter.limit("20 per minute")
def upload_resume():
    """Upload a PDF resume, extract plain text via PyMuPDF, and persist metadata."""
    user = get_current_user()
    if user is None:
        return jsonify({"error": "Authenticated user was not found."}), 401

    if "file" not in request.files:
        return jsonify({"error": "No file was provided in the 'file' form field."}), 400

    uploaded_file = request.files["file"]
    if not uploaded_file or not uploaded_file.filename:
        return jsonify({"error": "Please select a PDF file to upload."}), 400

    file_bytes = uploaded_file.read()
    max_size = int(current_app.config.get("MAX_CONTENT_LENGTH", 5 * 1024 * 1024))

    try:
        parsed = validate_and_extract_pdf(
            raw_filename=uploaded_file.filename,
            file_bytes=file_bytes,
            max_size_bytes=max_size,
        )
    except PDFValidationError as exc:
        return jsonify({"error": exc.message}), exc.status_code

    upload_folder = current_app.config["UPLOAD_FOLDER"]

    try:
        save_pdf_to_disk(upload_folder, parsed.stored_file_name, file_bytes)
    except OSError as exc:
        current_app.logger.error("Failed to write resume file to disk: %s", exc)
        return jsonify({"error": "Unable to store uploaded resume file."}), 500

    resume = Resume(
        user_id=user.id,
        file_name=parsed.original_file_name,
        stored_file_name=parsed.stored_file_name,
        extracted_text=parsed.extracted_text,
        file_size=parsed.file_size,
        page_count=parsed.page_count,
    )

    try:
        db.session.add(resume)
        db.session.commit()
    except SQLAlchemyError as exc:
        db.session.rollback()
        try:
            delete_pdf_from_disk(upload_folder, parsed.stored_file_name)
        except OSError:
            pass
        current_app.logger.error("Database error saving resume metadata: %s", exc)
        return jsonify({"error": "Unable to save resume metadata due to a database error."}), 500

    message = (
        "Resume uploaded, but no selectable text was found. Scanned PDFs require OCR, "
        "which is not yet supported."
        if parsed.is_scanned
        else "Resume uploaded and text extracted successfully."
    )

    return jsonify(
        {
            "message": message,
            "resume": resume.to_dict(include_text=True),
        }
    ), 201


@resumes_bp.get("")
@jwt_required()
def list_resumes():
    """List all resumes belonging to the authenticated user."""
    user = get_current_user()
    if user is None:
        return jsonify({"error": "Authenticated user was not found."}), 401

    try:
        resumes = (
            Resume.query.filter_by(user_id=user.id)
            .order_by(Resume.uploaded_at.desc(), Resume.id.desc())
            .all()
        )
    except SQLAlchemyError as exc:
        current_app.logger.error("Database error listing resumes: %s", exc)
        return jsonify({"error": "Unable to load resumes due to a database error."}), 500

    return jsonify({"resumes": [resume.to_dict() for resume in resumes]}), 200


@resumes_bp.get("/<int:resume_id>")
@jwt_required()
def get_resume(resume_id: int):
    """Return metadata for a specific resume owned by the authenticated user."""
    try:
        resume, error_response = _get_authorized_resume(resume_id)
    except SQLAlchemyError as exc:
        current_app.logger.error("Database error fetching resume %s: %s", resume_id, exc)
        return jsonify({"error": "Unable to fetch resume due to a database error."}), 500

    if error_response:
        return error_response

    return jsonify({"resume": resume.to_dict()}), 200


@resumes_bp.get("/<int:resume_id>/text")
@jwt_required()
def get_resume_text(resume_id: int):
    """Return extracted text for a specific resume owned by the authenticated user."""
    try:
        resume, error_response = _get_authorized_resume(resume_id)
    except SQLAlchemyError as exc:
        current_app.logger.error("Database error fetching resume text %s: %s", resume_id, exc)
        return jsonify({"error": "Unable to fetch extracted text due to a database error."}), 500

    if error_response:
        return error_response

    return jsonify(
        {
            "resume_id": resume.id,
            "file_name": resume.file_name,
            "page_count": resume.page_count,
            "extraction_status": resume.extraction_status,
            "extraction_message": resume.extraction_message,
            "extracted_text": resume.extracted_text,
        }
    ), 200


@resumes_bp.delete("/<int:resume_id>")
@jwt_required()
def delete_resume(resume_id: int):
    """Delete a resume record and its associated file for the authenticated owner."""
    try:
        resume, error_response = _get_authorized_resume(resume_id)
    except SQLAlchemyError as exc:
        current_app.logger.error("Database error locating resume %s for deletion: %s", resume_id, exc)
        return jsonify({"error": "Unable to delete resume due to a database error."}), 500

    if error_response:
        return error_response

    stored_name = resume.stored_file_name
    upload_folder = current_app.config["UPLOAD_FOLDER"]

    try:
        db.session.delete(resume)
        db.session.commit()
    except SQLAlchemyError as exc:
        db.session.rollback()
        current_app.logger.error("Database error deleting resume %s: %s", resume_id, exc)
        return jsonify({"error": "Unable to delete resume due to a database error."}), 500

    try:
        delete_pdf_from_disk(upload_folder, stored_name)
    except (OSError, ValueError) as exc:
        current_app.logger.warning(
            "Resume %s deleted from DB, but failed to remove stored file: %s",
            resume_id,
            exc,
        )

    return jsonify({"message": "Resume deleted successfully."}), 200
