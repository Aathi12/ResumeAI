from flask import Blueprint, current_app, jsonify, request
from flask_jwt_extended import jwt_required
from sqlalchemy import or_
from sqlalchemy.exc import SQLAlchemyError

from app.extensions import db, limiter
from app.models.job_description import JobDescription
from app.utils.auth import get_current_user, verify_resource_ownership
from app.utils.validators import validate_job_payload

jobs_bp = Blueprint("jobs", __name__)


def _parse_json_payload():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return None, (jsonify({"error": "Request body must be a valid JSON object."}), 400)
    return data, None


def _get_authorized_job(job_id: int):
    """Fetch authenticated user and verify ownership of the target job description."""
    user = get_current_user()
    if user is None:
        return None, (jsonify({"error": "Authenticated user was not found."}), 401)

    job = db.session.get(JobDescription, job_id)
    if job is None:
        return None, (jsonify({"error": "Job description not found."}), 404)

    if not verify_resource_ownership(job.user_id, user.id):
        return None, (
            jsonify({"error": "You do not have permission to access this job description."}),
            403,
        )

    return job, None


@jobs_bp.post("")
@jwt_required()
@limiter.limit("30 per minute")
def create_job():
    """Create a new saved job description for the authenticated user."""
    user = get_current_user()
    if user is None:
        return jsonify({"error": "Authenticated user was not found."}), 401

    data, error_response = _parse_json_payload()
    if error_response:
        return error_response

    cleaned, field_errors = validate_job_payload(data)
    if field_errors or cleaned is None:
        return jsonify({"error": "Validation failed.", "fields": field_errors}), 400

    job = JobDescription(user_id=user.id, **cleaned)

    try:
        db.session.add(job)
        db.session.commit()
    except SQLAlchemyError as exc:
        db.session.rollback()
        current_app.logger.error("Database error creating job description: %s", exc)
        return jsonify({"error": "Unable to save job description due to a database error."}), 500

    return jsonify(
        {
            "message": "Job description created successfully.",
            "job": job.to_dict(),
        }
    ), 201


@jobs_bp.get("")
@jwt_required()
def list_jobs():
    """List saved job descriptions belonging to the authenticated user."""
    user = get_current_user()
    if user is None:
        return jsonify({"error": "Authenticated user was not found."}), 401

    search_query = (request.args.get("q") or "").strip()

    try:
        query = JobDescription.query.filter_by(user_id=user.id)
        if search_query:
            pattern = f"%{search_query}%"
            query = query.filter(
                or_(
                    JobDescription.job_title.ilike(pattern),
                    JobDescription.company_name.ilike(pattern),
                    JobDescription.location.ilike(pattern),
                    JobDescription.description.ilike(pattern),
                )
            )
        jobs = query.order_by(JobDescription.updated_at.desc(), JobDescription.id.desc()).all()
    except SQLAlchemyError as exc:
        current_app.logger.error("Database error listing job descriptions: %s", exc)
        return jsonify({"error": "Unable to load job descriptions due to a database error."}), 500

    return jsonify({"jobs": [job.to_dict() for job in jobs]}), 200


@jobs_bp.get("/<int:job_id>")
@jwt_required()
def get_job(job_id: int):
    """Retrieve a single job description owned by the authenticated user."""
    try:
        job, error_response = _get_authorized_job(job_id)
    except SQLAlchemyError as exc:
        current_app.logger.error("Database error fetching job %s: %s", job_id, exc)
        return jsonify({"error": "Unable to fetch job description due to a database error."}), 500

    if error_response:
        return error_response

    return jsonify({"job": job.to_dict()}), 200


@jobs_bp.put("/<int:job_id>")
@jwt_required()
def update_job(job_id: int):
    """Update an existing job description owned by the authenticated user."""
    try:
        job, error_response = _get_authorized_job(job_id)
    except SQLAlchemyError as exc:
        current_app.logger.error("Database error fetching job %s for update: %s", job_id, exc)
        return jsonify({"error": "Unable to update job description due to a database error."}), 500

    if error_response:
        return error_response

    data, json_error = _parse_json_payload()
    if json_error:
        return json_error

    cleaned, field_errors = validate_job_payload(data)
    if field_errors or cleaned is None:
        return jsonify({"error": "Validation failed.", "fields": field_errors}), 400

    job.job_title = cleaned["job_title"]
    job.company_name = cleaned["company_name"]
    job.description = cleaned["description"]
    job.location = cleaned["location"]
    job.employment_type = cleaned["employment_type"]
    job.experience_level = cleaned["experience_level"]

    try:
        db.session.commit()
    except SQLAlchemyError as exc:
        db.session.rollback()
        current_app.logger.error("Database error updating job %s: %s", job_id, exc)
        return jsonify({"error": "Unable to update job description due to a database error."}), 500

    return jsonify(
        {
            "message": "Job description updated successfully.",
            "job": job.to_dict(),
        }
    ), 200


@jobs_bp.delete("/<int:job_id>")
@jwt_required()
def delete_job(job_id: int):
    """Delete a job description owned by the authenticated user."""
    try:
        job, error_response = _get_authorized_job(job_id)
    except SQLAlchemyError as exc:
        current_app.logger.error("Database error locating job %s for deletion: %s", job_id, exc)
        return jsonify({"error": "Unable to delete job description due to a database error."}), 500

    if error_response:
        return error_response

    try:
        db.session.delete(job)
        db.session.commit()
    except SQLAlchemyError as exc:
        db.session.rollback()
        current_app.logger.error("Database error deleting job %s: %s", job_id, exc)
        return jsonify({"error": "Unable to delete job description due to a database error."}), 500

    return jsonify({"message": "Job description deleted successfully."}), 200
