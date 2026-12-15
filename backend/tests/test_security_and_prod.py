import pytest

from app import create_app
from config import normalize_mysql_url


def test_security_headers_and_cors_expose_headers(client):
    health_resp = client.get("/api/health")
    assert health_resp.status_code == 200
    assert health_resp.headers.get("X-Content-Type-Options") == "nosniff"
    assert health_resp.headers.get("X-Frame-Options") == "DENY"
    assert health_resp.headers.get("Referrer-Policy") == "strict-origin-when-cross-origin"

    login_resp = client.post(
        "/api/auth/login",
        json={"email": "nobody@example.com", "password": "Password123"},
    )
    assert login_resp.status_code == 401
    assert "no-store" in (login_resp.headers.get("Cache-Control") or "")


def test_production_config_requires_secrets_disables_debug_and_blocks_wildcard_cors():
    with pytest.raises(RuntimeError):
        create_app(
            "production",
            config_overrides={
                "SECRET_KEY": None,
                "JWT_SECRET_KEY": None,
                "SQLALCHEMY_DATABASE_URI": None,
            },
        )

    with pytest.raises(RuntimeError):
        create_app(
            "production",
            config_overrides={
                "SECRET_KEY": "a" * 32,
                "JWT_SECRET_KEY": "b" * 32,
                "SQLALCHEMY_DATABASE_URI": "sqlite:///:memory:",
                "CORS_ORIGINS": ["*"],
            },
        )

    prod_app = create_app(
        "production",
        config_overrides={
            "SECRET_KEY": "a" * 32,
            "JWT_SECRET_KEY": "b" * 32,
            "SQLALCHEMY_DATABASE_URI": "sqlite:///:memory:",
            "CORS_ORIGINS": ["https://resumeai-app.vercel.app"],
        },
    )
    assert prod_app.config["DEBUG"] is False
    assert prod_app.config["TESTING"] is False
    assert prod_app.config["TRUST_PROXY_HEADERS"] is True


def test_normalize_mysql_url_converts_scheme_to_pymysql():
    assert (
        normalize_mysql_url("mysql://user:pass@host.example:3306/resumeai_db")
        == "mysql+pymysql://user:pass@host.example:3306/resumeai_db"
    )
    assert (
        normalize_mysql_url("mysql+pymysql://user:pass@host.example:3306/resumeai_db")
        == "mysql+pymysql://user:pass@host.example:3306/resumeai_db"
    )
