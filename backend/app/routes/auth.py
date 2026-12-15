from flask import Blueprint, current_app, jsonify, request
from flask_jwt_extended import create_access_token, jwt_required
from sqlalchemy.exc import IntegrityError, SQLAlchemyError

from app.extensions import db, limiter
from app.models.user import User
from app.utils.auth import get_current_user
from app.utils.validators import (
    normalize_email,
    validate_email,
    validate_name,
    validate_password,
)

auth_bp = Blueprint("auth", __name__)


def _parse_json_payload() -> tuple[dict | None, tuple | None]:
    """Parse JSON request body and return a standardized 400 error if invalid."""
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return None, (jsonify({"error": "Request body must be a valid JSON object."}), 400)
    return data, None


@auth_bp.post("/register")
@limiter.limit("10 per minute")
def register():
    """Register a new user account with validated inputs and hashed password."""
    data, error_response = _parse_json_payload()
    if error_response:
        return error_response

    name = data.get("name")
    email = data.get("email")
    password = data.get("password")

    errors: dict[str, str] = {}
    name_ok, name_err = validate_name(name)
    if not name_ok and name_err:
        errors["name"] = name_err

    email_ok, email_err = validate_email(email)
    if not email_ok and email_err:
        errors["email"] = email_err

    password_ok, password_err = validate_password(password)
    if not password_ok and password_err:
        errors["password"] = password_err

    if errors:
        return jsonify({"error": "Validation failed.", "fields": errors}), 400

    normalized_email = normalize_email(email)

    try:
        existing_user = User.query.filter_by(email=normalized_email).first()
        if existing_user is not None:
            return jsonify({"error": "An account with this email already exists."}), 409

        user = User(name=name.strip(), email=normalized_email)
        user.set_password(password)
        db.session.add(user)
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        return jsonify({"error": "An account with this email already exists."}), 409
    except SQLAlchemyError as exc:
        db.session.rollback()
        current_app.logger.error("Database error during registration: %s", exc)
        return jsonify({"error": "Unable to complete registration due to a database error."}), 500

    return jsonify(
        {
            "message": "User registered successfully.",
            "user": user.to_dict(),
        }
    ), 201


@auth_bp.post("/login")
@limiter.limit("10 per minute")
def login():
    """Authenticate user credentials and issue a JWT access token."""
    data, error_response = _parse_json_payload()
    if error_response:
        return error_response

    email = data.get("email")
    password = data.get("password")

    email_ok, email_err = validate_email(email)
    if not email_ok:
        return jsonify({"error": email_err or "Valid email is required."}), 400

    if not isinstance(password, str) or not password:
        return jsonify({"error": "Password is required."}), 400

    normalized_email = normalize_email(email)

    try:
        user = User.query.filter_by(email=normalized_email).first()
    except SQLAlchemyError as exc:
        current_app.logger.error("Database error during login: %s", exc)
        return jsonify({"error": "Unable to process login due to a database error."}), 500

    if user is None or not user.check_password(password):
        return jsonify({"error": "Invalid email or password."}), 401

    access_token = create_access_token(identity=str(user.id))
    expires_delta = current_app.config.get("JWT_ACCESS_TOKEN_EXPIRES")
    expires_in = int(expires_delta.total_seconds()) if expires_delta else 3600

    return jsonify(
        {
            "message": "Login successful.",
            "access_token": access_token,
            "token_type": "Bearer",
            "expires_in": expires_in,
            "user": user.to_dict(),
        }
    ), 200


@auth_bp.get("/me")
@jwt_required()
def get_me():
    """Return the authenticated user's profile."""
    try:
        user = get_current_user()
    except SQLAlchemyError as exc:
        current_app.logger.error("Database error fetching profile: %s", exc)
        return jsonify({"error": "Unable to fetch user profile due to a database error."}), 500

    if user is None:
        return jsonify({"error": "Authenticated user was not found."}), 401

    return jsonify({"user": user.to_dict()}), 200
