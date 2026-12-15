from flask import jsonify
from flask_jwt_extended import JWTManager, get_jwt_identity

from app.extensions import db
from app.models.user import User


def get_current_user() -> User | None:
    """Load the authenticated User from the current JWT identity."""
    identity = get_jwt_identity()
    if identity is None:
        return None
    try:
        user_id = int(identity)
    except (TypeError, ValueError):
        return None
    return db.session.get(User, user_id)


def verify_resource_ownership(resource_user_id: int, current_user_id: int) -> bool:
    """Verify that the authenticated user owns the requested resource."""
    return resource_user_id == current_user_id


def register_jwt_handlers(jwt_manager: JWTManager) -> None:
    """Register consistent JSON 401 responses for JWT errors."""

    @jwt_manager.unauthorized_loader
    def handle_missing_token(reason: str):
        return jsonify({"error": "Authentication required.", "details": reason}), 401

    @jwt_manager.invalid_token_loader
    def handle_invalid_token(reason: str):
        return jsonify({"error": "Invalid authentication token.", "details": reason}), 401

    @jwt_manager.expired_token_loader
    def handle_expired_token(_jwt_header, _jwt_payload):
        return jsonify({"error": "Authentication token has expired."}), 401

    @jwt_manager.revoked_token_loader
    def handle_revoked_token(_jwt_header, _jwt_payload):
        return jsonify({"error": "Authentication token has been revoked."}), 401
