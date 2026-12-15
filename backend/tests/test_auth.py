from datetime import timedelta
from flask_jwt_extended import create_access_token

from app.models.user import User
from app.utils.auth import verify_resource_ownership


def test_register_success_and_persists_user(client, app):
    payload = {
        "name": "Test User",
        "email": "test@example.com",
        "password": "SecurePassword123",
    }
    response = client.post("/api/auth/register", json=payload)

    assert response.status_code == 201
    data = response.get_json()
    assert data["message"] == "User registered successfully."
    assert data["user"]["name"] == "Test User"
    assert data["user"]["email"] == "test@example.com"
    assert "password" not in data["user"]
    assert "password_hash" not in data["user"]
    assert "password_hash" not in data

    with app.app_context():
        saved_user = User.query.filter_by(email="test@example.com").first()
        assert saved_user is not None
        assert saved_user.name == "Test User"
        assert saved_user.password_hash != "SecurePassword123"
        assert saved_user.check_password("SecurePassword123") is True


def test_register_duplicate_email_prevented(client):
    payload = {
        "name": "Test User",
        "email": "test@example.com",
        "password": "SecurePassword123",
    }
    first = client.post("/api/auth/register", json=payload)
    assert first.status_code == 201

    duplicate = client.post(
        "/api/auth/register",
        json={
            "name": "Another User",
            "email": "TEST@Example.com",
            "password": "AnotherPassword123",
        },
    )
    assert duplicate.status_code == 409
    assert "already exists" in duplicate.get_json()["error"].lower()


def test_register_missing_fields(client):
    response = client.post("/api/auth/register", json={"email": "test@example.com"})
    assert response.status_code == 400
    data = response.get_json()
    assert data["error"] == "Validation failed."
    assert "name" in data["fields"]
    assert "password" in data["fields"]


def test_register_invalid_email(client):
    response = client.post(
        "/api/auth/register",
        json={
            "name": "Test User",
            "email": "not-an-email",
            "password": "SecurePassword123",
        },
    )
    assert response.status_code == 400
    data = response.get_json()
    assert "email" in data["fields"]


def test_register_weak_password(client):
    response = client.post(
        "/api/auth/register",
        json={
            "name": "Test User",
            "email": "test@example.com",
            "password": "short",
        },
    )
    assert response.status_code == 400
    data = response.get_json()
    assert "password" in data["fields"]


def test_login_success_returns_jwt_without_password_hash(client):
    client.post(
        "/api/auth/register",
        json={
            "name": "Test User",
            "email": "test@example.com",
            "password": "SecurePassword123",
        },
    )

    response = client.post(
        "/api/auth/login",
        json={
            "email": "test@example.com",
            "password": "SecurePassword123",
        },
    )
    assert response.status_code == 200
    data = response.get_json()
    assert "access_token" in data and isinstance(data["access_token"], str)
    assert data["token_type"] == "Bearer"
    assert data["user"]["email"] == "test@example.com"
    assert "password_hash" not in data["user"]
    assert "password" not in data["user"]


def test_login_incorrect_password_returns_generic_error(client):
    client.post(
        "/api/auth/register",
        json={
            "name": "Test User",
            "email": "test@example.com",
            "password": "SecurePassword123",
        },
    )

    response = client.post(
        "/api/auth/login",
        json={
            "email": "test@example.com",
            "password": "WrongPassword999",
        },
    )
    assert response.status_code == 401
    assert response.get_json()["error"] == "Invalid email or password."


def test_login_unknown_email_returns_same_generic_error(client):
    response = client.post(
        "/api/auth/login",
        json={
            "email": "unknown@example.com",
            "password": "SecurePassword123",
        },
    )
    assert response.status_code == 401
    assert response.get_json()["error"] == "Invalid email or password."


def test_me_requires_jwt(client):
    response = client.get("/api/auth/me")
    assert response.status_code == 401
    assert "error" in response.get_json()


def test_me_rejects_invalid_jwt(client):
    response = client.get(
        "/api/auth/me",
        headers={"Authorization": "Bearer invalid.jwt.token"},
    )
    assert response.status_code == 401
    assert "error" in response.get_json()


def test_me_rejects_expired_jwt(client, app):
    client.post(
        "/api/auth/register",
        json={
            "name": "Test User",
            "email": "test@example.com",
            "password": "SecurePassword123",
        },
    )
    with app.app_context():
        user = User.query.filter_by(email="test@example.com").first()
        expired_token = create_access_token(
            identity=str(user.id),
            expires_delta=timedelta(seconds=-1),
        )

    response = client.get(
        "/api/auth/me",
        headers={"Authorization": f"Bearer {expired_token}"},
    )
    assert response.status_code == 401
    assert "expired" in response.get_json()["error"].lower()


def test_me_success_returns_authenticated_user(client):
    client.post(
        "/api/auth/register",
        json={
            "name": "Test User",
            "email": "test@example.com",
            "password": "SecurePassword123",
        },
    )
    login_resp = client.post(
        "/api/auth/login",
        json={
            "email": "test@example.com",
            "password": "SecurePassword123",
        },
    )
    token = login_resp.get_json()["access_token"]

    me_resp = client.get(
        "/api/auth/me",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert me_resp.status_code == 200
    data = me_resp.get_json()
    assert data["user"]["email"] == "test@example.com"
    assert data["user"]["name"] == "Test User"
    assert "password_hash" not in data["user"]
    assert "password" not in data["user"]


def test_ownership_helper():
    assert verify_resource_ownership(42, 42) is True
    assert verify_resource_ownership(42, 99) is False


def test_login_rate_limiting_enforced():
    from app import create_app
    from app.extensions import db

    rl_app = create_app("testing", config_overrides={"RATELIMIT_ENABLED": True})
    with rl_app.app_context():
        db.create_all()
        test_client = rl_app.test_client()
        for _ in range(10):
            resp = test_client.post(
                "/api/auth/login",
                json={"email": "nobody@example.com", "password": "Password123"},
            )
            assert resp.status_code == 401

        rate_limited_resp = test_client.post(
            "/api/auth/login",
            json={"email": "nobody@example.com", "password": "Password123"},
        )
        assert rate_limited_resp.status_code == 429
        assert "rate limit" in rate_limited_resp.get_json()["error"].lower()
        db.session.remove()
        db.drop_all()
