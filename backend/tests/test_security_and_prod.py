import ssl
import pytest

from app import create_app
from config import _build_mysql_connect_args, normalize_mysql_url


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


def test_mysql_tls_connect_args_support_ca_path_and_strict_default_context(monkeypatch):
    monkeypatch.setenv("MYSQL_SSL_CA", "/etc/ssl/certs/ca-certificates.crt")
    monkeypatch.delenv("MYSQL_SSL_REQUIRED", raising=False)
    args_with_ca = _build_mysql_connect_args(5)
    assert args_with_ca["ssl"] == {"ca": "/etc/ssl/certs/ca-certificates.crt"}
    assert args_with_ca["charset"] == "utf8mb4"

    monkeypatch.delenv("MYSQL_SSL_CA", raising=False)
    monkeypatch.setenv("MYSQL_SSL_REQUIRED", "true")
    args_with_ctx = _build_mysql_connect_args(5)
    assert isinstance(args_with_ctx["ssl"], ssl.SSLContext)
    assert args_with_ctx["ssl"].verify_mode == ssl.CERT_REQUIRED
    assert args_with_ctx["ssl"].check_hostname is True
