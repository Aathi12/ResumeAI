from flask import Blueprint, current_app, jsonify
from sqlalchemy import text

from app.extensions import db

health_bp = Blueprint("health", __name__)


@health_bp.get("/health")
def health_check():
    """Return service health and database connectivity status."""
    db_status = "disconnected"
    db_error = None

    try:
        db.session.execute(text("SELECT 1"))
        db_status = "connected"
    except Exception as exc:
        db_error = str(exc.__class__.__name__)
        current_app.logger.warning("Database health check failed: %s", db_error)

    return jsonify(
        {
            "status": "ok",
            "service": "resumeai-backend",
            "database": db_status,
            "database_error": db_error,
        }
    ), 200
