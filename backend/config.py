import os
import ssl
from datetime import timedelta
from pathlib import Path
from urllib.parse import quote_plus
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent
ROOT_DIR = BASE_DIR.parent

# Load backend/.env first, then root .env if present
load_dotenv(BASE_DIR / ".env")
load_dotenv(ROOT_DIR / ".env")


def _parse_cors_origins(raw_origins: str) -> list[str]:
    return [origin.strip().rstrip("/") for origin in raw_origins.split(",") if origin.strip()]


def normalize_mysql_url(raw_url: str | None) -> str | None:
    """Ensure mysql:// URLs use the PyMySQL driver and preserve query parameters."""
    if not raw_url:
        return None
    cleaned = raw_url.strip()
    if cleaned.startswith("mysql://"):
        return "mysql+pymysql://" + cleaned[len("mysql://"):]
    return cleaned


def _build_mysql_uri_from_env() -> str | None:
    """Build SQLAlchemy MySQL URI from environment variables without hardcoded secrets."""
    direct_url = normalize_mysql_url(os.getenv("DATABASE_URL"))
    if direct_url:
        return direct_url

    db_user = os.getenv("MYSQL_USER")
    db_password = os.getenv("MYSQL_PASSWORD")
    db_host = os.getenv("MYSQL_HOST", "127.0.0.1")
    db_port = os.getenv("MYSQL_PORT", "3306")
    db_name = os.getenv("MYSQL_DATABASE", "resumeai_db")

    if db_user and db_password is not None:
        encoded_user = quote_plus(db_user)
        encoded_password = quote_plus(db_password)
        return (
            f"mysql+pymysql://{encoded_user}:{encoded_password}"
            f"@{db_host}:{db_port}/{db_name}?charset=utf8mb4"
        )

    return None


def _build_mysql_connect_args(timeout_seconds: int) -> dict:
    connect_args: dict[str, object] = {
        "connect_timeout": timeout_seconds,
        "charset": "utf8mb4",
    }
    ssl_ca = os.getenv("MYSQL_SSL_CA", "").strip()
    ssl_required = os.getenv("MYSQL_SSL_REQUIRED", "").strip().lower() in {"1", "true", "yes"}
    if ssl_ca:
        connect_args["ssl"] = {"ca": ssl_ca}
    elif ssl_required:
        ctx = ssl.create_default_context()
        ctx.check_hostname = True
        ctx.verify_mode = ssl.CERT_REQUIRED
        connect_args["ssl"] = ctx
    return connect_args


class BaseConfig:
    """Base configuration shared across environments."""

    DEBUG = False
    TESTING = False

    SECRET_KEY = os.getenv("SECRET_KEY")
    JWT_SECRET_KEY = os.getenv("JWT_SECRET_KEY")
    JWT_ACCESS_TOKEN_EXPIRES = timedelta(
        seconds=int(os.getenv("JWT_ACCESS_TOKEN_EXPIRES_SECONDS", "3600"))
    )

    SQLALCHEMY_DATABASE_URI = _build_mysql_uri_from_env()
    SQLALCHEMY_TRACK_MODIFICATIONS = False
    SQLALCHEMY_ENGINE_OPTIONS = (
        {
            "pool_pre_ping": True,
            "pool_recycle": 280,
            "connect_args": _build_mysql_connect_args(2),
        }
        if (SQLALCHEMY_DATABASE_URI or "").startswith("mysql")
        else {}
    )

    UPLOAD_FOLDER = str((BASE_DIR / os.getenv("UPLOAD_FOLDER", "uploads")).resolve())
    MAX_CONTENT_LENGTH = int(os.getenv("MAX_CONTENT_LENGTH", str(5 * 1024 * 1024)))
    ALLOWED_EXTENSIONS = {"pdf"}

    CORS_ORIGINS = _parse_cors_origins(
        os.getenv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173")
    )
    RATELIMIT_STORAGE_URI = os.getenv("RATELIMIT_STORAGE_URI", "memory://")
    RATELIMIT_HEADERS_ENABLED = True
    TRUST_PROXY_HEADERS = False


class DevelopmentConfig(BaseConfig):
    """Local development configuration."""

    DEBUG = True


class TestingConfig(BaseConfig):
    """Automated testing configuration using in-memory SQLite."""

    TESTING = True
    DEBUG = False
    SECRET_KEY = os.getenv("TEST_SECRET_KEY", "test-secret-key-for-resumeai-automated-suite")
    JWT_SECRET_KEY = os.getenv("TEST_JWT_SECRET_KEY", "test-jwt-secret-key-for-resumeai-32-bytes-min")
    SQLALCHEMY_DATABASE_URI = os.getenv("TEST_DATABASE_URL", "sqlite:///:memory:")
    SQLALCHEMY_ENGINE_OPTIONS = {}
    RATELIMIT_ENABLED = False


class ProductionConfig(BaseConfig):
    """Production configuration with debug disabled and explicit CORS origins."""

    DEBUG = False
    TRUST_PROXY_HEADERS = True
    CORS_ORIGINS = _parse_cors_origins(os.getenv("CORS_ORIGINS", ""))
    SQLALCHEMY_ENGINE_OPTIONS = (
        {
            "pool_pre_ping": True,
            "pool_recycle": 280,
            "pool_size": int(os.getenv("DB_POOL_SIZE", "5")),
            "max_overflow": int(os.getenv("DB_MAX_OVERFLOW", "10")),
            "connect_args": _build_mysql_connect_args(5),
        }
        if (BaseConfig.SQLALCHEMY_DATABASE_URI or "").startswith("mysql")
        else {}
    )


CONFIG_MAP = {
    "development": DevelopmentConfig,
    "testing": TestingConfig,
    "production": ProductionConfig,
}


def get_config(config_name: str | None = None):
    env_name = (config_name or os.getenv("FLASK_ENV", "development")).lower()
    return CONFIG_MAP.get(env_name, DevelopmentConfig)
