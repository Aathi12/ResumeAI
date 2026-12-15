from io import BytesIO

from flask import Blueprint, current_app, jsonify, request, send_file
from flask_jwt_extended import jwt_required
from sqlalchemy.exc import SQLAlchemyError

from app.extensions import db, limiter
from app.models.job_description import JobDescription
from app.models.resume import Resume
from app.models.resume_analysis import ResumeAnalysis
from app.services.analysis_service import analyze_resume_against_job
from app.services.pdf_report_service import (
    build_safe_report_filename,
    generate_analysis_report_pdf,
)
from app.utils.auth import get_current_user, verify_resource_ownership

analysis_bp = Blueprint("analysis", __name__)


def _parse_positive_int(value: object) -> int | None:
    if isinstance(value, bool) or not isinstance(value, int):
        return None
    return value if value > 0 else None


def _get_authorized_analysis(analysis_id: int):
    user = get_current_user()
    if user is None:
        return None, (jsonify({"error": "Authenticated user was not found."}), 401)

    analysis = db.session.get(ResumeAnalysis, analysis_id)
    if analysis is None:
        return None, (jsonify({"error": "Analysis record not found."}), 404)

    if not verify_resource_ownership(analysis.user_id, user.id):
        return None, (
            jsonify({"error": "You do not have permission to access this analysis."}),
            403,
        )

    return analysis, None


@analysis_bp.post("/analyze")
@jwt_required()
@limiter.limit("30 per minute")
def analyze_resume():
    """Analyze a user's uploaded resume against a saved job description."""
    user = get_current_user()
    if user is None:
        return jsonify({"error": "Authenticated user was not found."}), 401

    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({"error": "Request body must be a valid JSON object."}), 400

    resume_id = _parse_positive_int(data.get("resume_id"))
    job_description_id = _parse_positive_int(data.get("job_description_id"))

    errors: dict[str, str] = {}
    if resume_id is None:
        errors["resume_id"] = "A valid positive integer resume_id is required."
    if job_description_id is None:
        errors["job_description_id"] = "A valid positive integer job_description_id is required."

    if errors:
        return jsonify({"error": "Validation failed.", "fields": errors}), 400

    try:
        resume = db.session.get(Resume, resume_id)
        if resume is None:
            return jsonify({"error": "Selected resume was not found."}), 404
        if not verify_resource_ownership(resume.user_id, user.id):
            return jsonify({"error": "You do not have permission to use this resume."}), 403

        job = db.session.get(JobDescription, job_description_id)
        if job is None:
            return jsonify({"error": "Selected job description was not found."}), 404
        if not verify_resource_ownership(job.user_id, user.id):
            return (
                jsonify({"error": "You do not have permission to use this job description."}),
                403,
            )

        result = analyze_resume_against_job(
            resume_text=resume.extracted_text or "",
            job_description_text=job.description or "",
        )

        analysis = ResumeAnalysis(
            user_id=user.id,
            resume_id=resume.id,
            job_description_id=job.id,
            overall_score=result.overall_score,
            skill_match_score=result.skill_match_score,
            keyword_match_score=result.keyword_match_score,
            similarity_score=result.similarity_score,
            matched_skills=result.matched_skills,
            missing_skills=result.missing_skills,
            recommendations=result.recommendations,
            resume_file_name=resume.file_name,
            job_title=job.job_title,
            company_name=job.company_name,
        )

        db.session.add(analysis)
        db.session.commit()
    except SQLAlchemyError as exc:
        db.session.rollback()
        current_app.logger.error("Database error saving resume analysis: %s", exc)
        return jsonify({"error": "Unable to complete analysis due to a database error."}), 500

    return jsonify(
        {
            "message": "Resume analysis completed successfully.",
            "analysis": analysis.to_dict(),
        }
    ), 201


@analysis_bp.get("")
@jwt_required()
def list_analyses():
    """List analysis history belonging to the authenticated user (newest first)."""
    user = get_current_user()
    if user is None:
        return jsonify({"error": "Authenticated user was not found."}), 401

    page = request.args.get("page", type=int)
    per_page = request.args.get("per_page", type=int)

    try:
        base_query = ResumeAnalysis.query.filter_by(user_id=user.id).order_by(
            ResumeAnalysis.created_at.desc(),
            ResumeAnalysis.id.desc(),
        )

        if page is not None or per_page is not None:
            safe_page = max(1, page or 1)
            safe_per_page = max(1, min(100, per_page or 20))
            pagination = base_query.paginate(
                page=safe_page,
                per_page=safe_per_page,
                error_out=False,
            )
            items = pagination.items
            total = pagination.total
        else:
            items = base_query.all()
            total = len(items)
            safe_page = 1
            safe_per_page = max(1, total)
    except SQLAlchemyError as exc:
        current_app.logger.error("Database error listing analyses: %s", exc)
        return jsonify({"error": "Unable to load analysis history due to a database error."}), 500

    return jsonify(
        {
            "analyses": [item.to_dict() for item in items],
            "total": total,
            "page": safe_page,
            "per_page": safe_per_page,
        }
    ), 200


@analysis_bp.get("/<int:analysis_id>")
@jwt_required()
def get_analysis(analysis_id: int):
    """Retrieve full details for a single analysis owned by the authenticated user."""
    try:
        analysis, error_response = _get_authorized_analysis(analysis_id)
    except SQLAlchemyError as exc:
        current_app.logger.error("Database error fetching analysis %s: %s", analysis_id, exc)
        return jsonify({"error": "Unable to fetch analysis due to a database error."}), 500

    if error_response:
        return error_response

    return jsonify({"analysis": analysis.to_dict()}), 200


@analysis_bp.get("/<int:analysis_id>/report")
@jwt_required()
def download_analysis_report(analysis_id: int):
    """Generate and stream a PDF report for an analysis owned by the authenticated user."""
    try:
        analysis, error_response = _get_authorized_analysis(analysis_id)
    except SQLAlchemyError as exc:
        current_app.logger.error(
            "Database error fetching analysis %s for PDF export: %s", analysis_id, exc
        )
        return jsonify({"error": "Unable to generate PDF report due to a database error."}), 500

    if error_response:
        return error_response

    try:
        pdf_bytes = generate_analysis_report_pdf(analysis)
    except Exception as exc:
        current_app.logger.error("Failed to generate PDF report for analysis %s: %s", analysis_id, exc)
        return jsonify({"error": "Unable to generate PDF report."}), 500

    filename = build_safe_report_filename(analysis)
    return send_file(
        BytesIO(pdf_bytes),
        mimetype="application/pdf",
        as_attachment=True,
        download_name=filename,
    )


@analysis_bp.delete("/<int:analysis_id>")
@jwt_required()
def delete_analysis(analysis_id: int):
    """Delete an analysis record owned by the authenticated user."""
    try:
        analysis, error_response = _get_authorized_analysis(analysis_id)
    except SQLAlchemyError as exc:
        current_app.logger.error(
            "Database error locating analysis %s for deletion: %s", analysis_id, exc
        )
        return jsonify({"error": "Unable to delete analysis due to a database error."}), 500

    if error_response:
        return error_response

    try:
        db.session.delete(analysis)
        db.session.commit()
    except SQLAlchemyError as exc:
        db.session.rollback()
        current_app.logger.error("Database error deleting analysis %s: %s", analysis_id, exc)
        return jsonify({"error": "Unable to delete analysis due to a database error."}), 500

    return jsonify({"message": "Analysis deleted successfully."}), 200
