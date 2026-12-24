from io import BytesIO

from flask import Blueprint, current_app, jsonify, request, send_file
from flask_jwt_extended import jwt_required
from sqlalchemy import or_
from sqlalchemy.exc import SQLAlchemyError

from app.extensions import db, limiter
from app.models.generated_resume import GeneratedResume
from app.models.job_description import JobDescription
from app.models.resume import Resume
from app.services.generated_resume_export_service import (
    build_safe_generated_resume_filename,
    generate_ats_resume_docx,
    generate_ats_resume_pdf,
)
from app.services.resume_generator_service import (
    apply_tailored_resume_edits,
    generate_tailored_resume_payload,
)
from app.utils.auth import get_current_user, verify_resource_ownership
from app.utils.validators import (
    MAX_COMPANY_NAME_LENGTH,
    MAX_JOB_DESCRIPTION_LENGTH,
    MAX_JOB_TITLE_LENGTH,
)

generator_bp = Blueprint("generator", __name__)

DOCX_MIME_TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"


def _parse_positive_int(value: object) -> int | None:
    if isinstance(value, bool) or not isinstance(value, int):
        return None
    return value if value > 0 else None


def _get_authorized_generated_resume(generated_id: int):
    user = get_current_user()
    if user is None:
        return None, (jsonify({"error": "Authenticated user was not found."}), 401)

    record = db.session.get(GeneratedResume, generated_id)
    if record is None:
        return None, (jsonify({"error": "Generated resume not found."}), 404)

    if not verify_resource_ownership(record.user_id, user.id):
        return None, (
            jsonify({"error": "You do not have permission to access this generated resume."}),
            403,
        )

    return record, None


@generator_bp.post("/generate")
@jwt_required()
@limiter.limit("20 per minute")
def generate_resume():
    """Generate a tailored, ATS-friendly resume version from an original resume and target job."""
    user = get_current_user()
    if user is None:
        return jsonify({"error": "Authenticated user was not found."}), 401

    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({"error": "Request body must be a valid JSON object."}), 400

    resume_id = _parse_positive_int(data.get("resume_id"))
    raw_job_id = data.get("job_description_id")
    job_description_id = _parse_positive_int(raw_job_id) if raw_job_id is not None else None

    errors: dict[str, str] = {}
    if resume_id is None:
        errors["resume_id"] = "A valid positive integer resume_id is required."

    if raw_job_id is not None and job_description_id is None:
        errors["job_description_id"] = "job_description_id must be a positive integer."

    if errors:
        return jsonify({"error": "Validation failed.", "fields": errors}), 400

    try:
        resume = db.session.get(Resume, resume_id)
        if resume is None:
            return jsonify({"error": "Selected original resume was not found."}), 404
        if not verify_resource_ownership(resume.user_id, user.id):
            return jsonify({"error": "You do not have permission to use this resume."}), 403

        if not (resume.extracted_text or "").strip():
            return (
                jsonify(
                    {
                        "error": (
                            "The selected original resume contains no extractable text. "
                            "Please upload a text-based PDF resume before generating a tailored version."
                        )
                    }
                ),
                400,
            )

        linked_job_id: int | None = None
        if job_description_id is not None:
            job = db.session.get(JobDescription, job_description_id)
            if job is None:
                return jsonify({"error": "Selected job description was not found."}), 404
            if not verify_resource_ownership(job.user_id, user.id):
                return (
                    jsonify({"error": "You do not have permission to use this job description."}),
                    403,
                )
            linked_job_id = job.id
            job_title = job.job_title
            company_name = job.company_name
            job_description_text = job.description
        else:
            raw_title = data.get("job_title")
            raw_company = data.get("company_name") or ""
            raw_desc = data.get("job_description")

            if not isinstance(raw_title, str) or not raw_title.strip():
                errors["job_title"] = "Target job title is required when pasting a job description."
            elif len(raw_title.strip()) > MAX_JOB_TITLE_LENGTH:
                errors["job_title"] = f"Job title must be {MAX_JOB_TITLE_LENGTH} characters or fewer."

            if not isinstance(raw_company, str):
                errors["company_name"] = "Company name must be a text value."
            elif len(raw_company.strip()) > MAX_COMPANY_NAME_LENGTH:
                errors["company_name"] = f"Company name must be {MAX_COMPANY_NAME_LENGTH} characters or fewer."

            if not isinstance(raw_desc, str) or not raw_desc.strip():
                errors["job_description"] = "Job description text is required."
            elif len(raw_desc.strip()) > MAX_JOB_DESCRIPTION_LENGTH:
                errors["job_description"] = (
                    f"Job description must be {MAX_JOB_DESCRIPTION_LENGTH:,} characters or fewer."
                )

            if errors:
                return jsonify({"error": "Validation failed.", "fields": errors}), 400

            job_title = raw_title.strip()
            company_name = raw_company.strip()
            job_description_text = raw_desc.strip()

        payload = generate_tailored_resume_payload(
            original_resume_text=resume.extracted_text,
            job_title=job_title,
            company_name=company_name,
            job_description_text=job_description_text,
        )

        custom_label = data.get("version_label")
        version_label = (
            custom_label.strip()[:200]
            if isinstance(custom_label, str) and custom_label.strip()
            else payload["version_label"]
        )

        record = GeneratedResume(
            user_id=user.id,
            original_resume_id=resume.id,
            job_description_id=linked_job_id,
            original_resume_file_name=resume.file_name,
            job_title=job_title,
            company_name=company_name,
            job_description_text=job_description_text,
            version_label=version_label,
            structured_content=payload["structured_content"],
            generated_text=payload["generated_text"],
            ats_score=payload["ats_score"],
            original_ats_score=payload["original_ats_score"],
            skill_match_score=payload["skill_match_score"],
            keyword_match_score=payload["keyword_match_score"],
            similarity_score=payload["similarity_score"],
            matched_skills=payload["matched_skills"],
            missing_skills=payload["missing_skills"],
            verified_resume_skills=payload["verified_resume_skills"],
            tailoring_notes=payload["tailoring_notes"],
        )
        db.session.add(record)
        db.session.commit()
    except SQLAlchemyError as exc:
        db.session.rollback()
        current_app.logger.error("Database error saving generated resume: %s", exc)
        return jsonify({"error": "Unable to generate tailored resume due to a database error."}), 500

    return (
        jsonify(
            {
                "message": "Tailored ATS resume generated successfully.",
                "generated_resume": record.to_dict(include_details=True),
            }
        ),
        201,
    )


@generator_bp.get("")
@jwt_required()
def list_generated_resumes():
    """List saved generated resume versions owned by the authenticated user."""
    user = get_current_user()
    if user is None:
        return jsonify({"error": "Authenticated user was not found."}), 401

    search_query = (request.args.get("q") or "").strip()
    page = request.args.get("page", type=int)
    per_page = request.args.get("per_page", type=int)

    try:
        query = GeneratedResume.query.filter_by(user_id=user.id)
        if search_query:
            pattern = f"%{search_query}%"
            query = query.filter(
                or_(
                    GeneratedResume.version_label.ilike(pattern),
                    GeneratedResume.job_title.ilike(pattern),
                    GeneratedResume.company_name.ilike(pattern),
                    GeneratedResume.original_resume_file_name.ilike(pattern),
                )
            )
        ordered = query.order_by(GeneratedResume.updated_at.desc(), GeneratedResume.id.desc())

        if page is not None or per_page is not None:
            safe_page = max(1, page or 1)
            safe_per_page = max(1, min(100, per_page or 20))
            pagination = ordered.paginate(page=safe_page, per_page=safe_per_page, error_out=False)
            items = pagination.items
            total = pagination.total
        else:
            items = ordered.all()
            total = len(items)
            safe_page = 1
            safe_per_page = max(1, total)
    except SQLAlchemyError as exc:
        current_app.logger.error("Database error listing generated resumes: %s", exc)
        return jsonify({"error": "Unable to load generated resumes due to a database error."}), 500

    return (
        jsonify(
            {
                "generated_resumes": [item.to_dict(include_details=False) for item in items],
                "total": total,
                "page": safe_page,
                "per_page": safe_per_page,
            }
        ),
        200,
    )


@generator_bp.get("/<int:generated_id>")
@jwt_required()
def get_generated_resume(generated_id: int):
    """Fetch full details and structured content for a generated resume owned by the user."""
    try:
        record, error_response = _get_authorized_generated_resume(generated_id)
    except SQLAlchemyError as exc:
        current_app.logger.error("Database error fetching generated resume %s: %s", generated_id, exc)
        return jsonify({"error": "Unable to fetch generated resume due to a database error."}), 500

    if error_response:
        return error_response

    return jsonify({"generated_resume": record.to_dict(include_details=True)}), 200


@generator_bp.put("/<int:generated_id>")
@jwt_required()
def update_generated_resume(generated_id: int):
    """Update editable sections of a generated resume while keeping original identity/dates locked."""
    try:
        record, error_response = _get_authorized_generated_resume(generated_id)
    except SQLAlchemyError as exc:
        current_app.logger.error("Database error locating generated resume %s: %s", generated_id, exc)
        return jsonify({"error": "Unable to update generated resume due to a database error."}), 500

    if error_response:
        return error_response

    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({"error": "Request body must be a valid JSON object."}), 400

    structured_updates = data.get("structured_content")
    if structured_updates is not None and not isinstance(structured_updates, dict):
        return jsonify({"error": "structured_content must be a JSON object."}), 400

    version_label = data.get("version_label")
    if version_label is not None:
        if not isinstance(version_label, str) or not version_label.strip():
            return jsonify({"error": "version_label cannot be empty."}), 400
        record.version_label = version_label.strip()[:200]

    if isinstance(structured_updates, dict):
        recomputed = apply_tailored_resume_edits(
            existing_structured=dict(record.structured_content or {}),
            updates=structured_updates,
            job_description_text=record.job_description_text,
            verified_resume_skills=list(record.verified_resume_skills or []),
            existing_missing_skills=list(record.missing_skills or []),
        )
        record.structured_content = recomputed["structured_content"]
        record.generated_text = recomputed["generated_text"]
        record.ats_score = recomputed["ats_score"]
        record.skill_match_score = recomputed["skill_match_score"]
        record.keyword_match_score = recomputed["keyword_match_score"]
        record.similarity_score = recomputed["similarity_score"]
        record.matched_skills = recomputed["matched_skills"]
        record.missing_skills = recomputed["missing_skills"]
        record.tailoring_notes = recomputed["tailoring_notes"]

    try:
        db.session.commit()
    except SQLAlchemyError as exc:
        db.session.rollback()
        current_app.logger.error("Database error updating generated resume %s: %s", generated_id, exc)
        return jsonify({"error": "Unable to save generated resume edits due to a database error."}), 500

    return (
        jsonify(
            {
                "message": "Tailored resume updated successfully.",
                "generated_resume": record.to_dict(include_details=True),
            }
        ),
        200,
    )


@generator_bp.delete("/<int:generated_id>")
@jwt_required()
def delete_generated_resume(generated_id: int):
    """Delete a generated resume version without altering the original uploaded resume."""
    try:
        record, error_response = _get_authorized_generated_resume(generated_id)
    except SQLAlchemyError as exc:
        current_app.logger.error("Database error locating generated resume %s: %s", generated_id, exc)
        return jsonify({"error": "Unable to delete generated resume due to a database error."}), 500

    if error_response:
        return error_response

    try:
        db.session.delete(record)
        db.session.commit()
    except SQLAlchemyError as exc:
        db.session.rollback()
        current_app.logger.error("Database error deleting generated resume %s: %s", generated_id, exc)
        return jsonify({"error": "Unable to delete generated resume due to a database error."}), 500

    return jsonify({"message": "Generated resume deleted successfully."}), 200


@generator_bp.get("/<int:generated_id>/pdf")
@jwt_required()
def download_generated_resume_pdf(generated_id: int):
    """Export a saved tailored resume version as an ATS-friendly PDF document."""
    try:
        record, error_response = _get_authorized_generated_resume(generated_id)
    except SQLAlchemyError as exc:
        current_app.logger.error("Database error fetching generated resume %s for PDF: %s", generated_id, exc)
        return jsonify({"error": "Unable to export PDF due to a database error."}), 500

    if error_response:
        return error_response

    try:
        pdf_bytes = generate_ats_resume_pdf(record)
    except Exception as exc:
        current_app.logger.error("Failed generating ATS PDF for generated resume %s: %s", generated_id, exc)
        return jsonify({"error": "Unable to generate PDF resume."}), 500

    filename = build_safe_generated_resume_filename(record, "pdf")
    return send_file(
        BytesIO(pdf_bytes),
        mimetype="application/pdf",
        as_attachment=True,
        download_name=filename,
    )


@generator_bp.get("/<int:generated_id>/docx")
@jwt_required()
def download_generated_resume_docx(generated_id: int):
    """Export a saved tailored resume version as an ATS-friendly DOCX document."""
    try:
        record, error_response = _get_authorized_generated_resume(generated_id)
    except SQLAlchemyError as exc:
        current_app.logger.error("Database error fetching generated resume %s for DOCX: %s", generated_id, exc)
        return jsonify({"error": "Unable to export DOCX due to a database error."}), 500

    if error_response:
        return error_response

    try:
        docx_bytes = generate_ats_resume_docx(record)
    except Exception as exc:
        current_app.logger.error("Failed generating ATS DOCX for generated resume %s: %s", generated_id, exc)
        return jsonify({"error": "Unable to generate DOCX resume."}), 500

    filename = build_safe_generated_resume_filename(record, "docx")
    return send_file(
        BytesIO(docx_bytes),
        mimetype=DOCX_MIME_TYPE,
        as_attachment=True,
        download_name=filename,
    )
