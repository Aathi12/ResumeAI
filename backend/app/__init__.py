import logging
from pathlib import Path
from flask import Flask, jsonify, request
from werkzeug.middleware.proxy_fix import ProxyFix

from config import get_config
from app.extensions import cors, db, jwt, limiter, migrate
from app.routes.analysis import analysis_bp
from app.routes.auth import auth_bp
from app.routes.generator import generator_bp
from app.routes.health import health_bp
from app.routes.jobs import jobs_bp
from app.routes.resumes import resumes_bp
from app.utils.auth import register_jwt_handlers


def create_app(
    config_name: str | None = None,
    config_overrides: dict | None = None,
) -> Flask:
    """Application factory for the ResumeAI Flask backend."""
    app = Flask(__name__)
    config_cls = get_config(config_name)
    app.config.from_object(config_cls)
    if config_overrides:
        app.config.update(config_overrides)

    if not (app.config.get("SQLALCHEMY_DATABASE_URI") or "").startswith("mysql"):
        app.config["SQLALCHEMY_ENGINE_OPTIONS"] = {}

    if app.config.get("TRUST_PROXY_HEADERS"):
        app.wsgi_app = ProxyFix(app.wsgi_app, x_for=1, x_proto=1, x_host=1)

    Path(app.config["UPLOAD_FOLDER"]).mkdir(parents=True, exist_ok=True)

    _configure_logging(app)
    _validate_runtime_config(app)
    _register_extensions(app)
    _register_models()
    _register_blueprints(app)
    _register_security_headers(app)
    _register_error_handlers(app)

    return app


def _configure_logging(app: Flask) -> None:
    log_level = logging.DEBUG if app.config.get("DEBUG") else logging.INFO
    logging.basicConfig(
        level=log_level,
        format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    )


def _validate_runtime_config(app: Flask) -> None:
    """Ensure required secrets and database configuration are present."""
    if app.config.get("TESTING"):
        return

    is_production = not app.config.get("DEBUG")
    db_uri = app.config.get("SQLALCHEMY_DATABASE_URI")
    secret_key = app.config.get("SECRET_KEY")
    jwt_secret_key = app.config.get("JWT_SECRET_KEY")

    if not db_uri:
        if is_production:
            raise RuntimeError("DATABASE_URL or MYSQL_* environment variables must be set in production.")
        app.logger.warning(
            "DATABASE_URL is not configured. Set DATABASE_URL or MYSQL_* variables in backend/.env."
        )

    if not secret_key or not jwt_secret_key:
        if is_production:
            raise RuntimeError("SECRET_KEY and JWT_SECRET_KEY must be configured in production.")
        app.logger.warning("SECRET_KEY or JWT_SECRET_KEY is not set in environment variables.")
    elif is_production and (len(secret_key) < 32 or len(jwt_secret_key) < 32):
        app.logger.warning(
            "SECRET_KEY and JWT_SECRET_KEY should each be at least 32 characters in production."
        )

    cors_origins = app.config.get("CORS_ORIGINS") or []
    if is_production:
        if "*" in cors_origins:
            raise RuntimeError(
                "Wildcard CORS origin '*' is not permitted in production with credentials enabled."
            )
        if not cors_origins:
            app.logger.warning(
                "CORS_ORIGINS is empty in production. Set CORS_ORIGINS to your deployed frontend URL."
            )


def _register_extensions(app: Flask) -> None:
    db.init_app(app)
    migrate.init_app(app, db)
    jwt.init_app(app)
    register_jwt_handlers(jwt)
    cors.init_app(
        app,
        resources={r"/api/*": {"origins": app.config["CORS_ORIGINS"]}},
        expose_headers=["Content-Disposition"],
        supports_credentials=True,
    )
    limiter.init_app(app)


def _register_models() -> None:
    """Import SQLAlchemy models so Flask-Migrate discovers metadata."""
    import app.models  # noqa: F401


def _register_blueprints(app: Flask) -> None:
    app.register_blueprint(health_bp, url_prefix="/api")
    app.register_blueprint(auth_bp, url_prefix="/api/auth")
    app.register_blueprint(resumes_bp, url_prefix="/api/resumes")
    app.register_blueprint(jobs_bp, url_prefix="/api/jobs")
    app.register_blueprint(analysis_bp, url_prefix="/api/analysis")
    app.register_blueprint(generator_bp, url_prefix="/api/generator")


def _register_security_headers(app: Flask) -> None:
    @app.after_request
    def add_security_headers(response):
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        if (
            request.path.startswith("/api/auth/")
            or request.path.endswith("/report")
            or request.path.endswith("/pdf")
            or request.path.endswith("/docx")
        ):
            response.headers["Cache-Control"] = "no-store"
        return response


def _register_error_handlers(app: Flask) -> None:
    @app.errorhandler(400)
    def handle_bad_request(_error):
        return jsonify({"error": "Bad request."}), 400

    @app.errorhandler(404)
    def handle_not_found(_error):
        return jsonify({"error": "Resource not found."}), 404

    @app.errorhandler(405)
    def handle_method_not_allowed(_error):
        return jsonify({"error": "Method not allowed."}), 405

    @app.errorhandler(413)
    def handle_payload_too_large(_error):
        return jsonify({"error": "Uploaded file exceeds the 5 MB size limit."}), 413

    @app.errorhandler(429)
    def handle_rate_limit(_error):
        return jsonify({"error": "Rate limit exceeded. Please try again shortly."}), 429

    @app.errorhandler(500)
    def handle_internal_error(_error):
        return jsonify({"error": "An internal server error occurred."}), 500
