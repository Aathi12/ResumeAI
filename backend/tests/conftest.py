import pytest

from app import create_app
from app.extensions import db


@pytest.fixture
def app(tmp_path):
    """Create a Flask application configured with TestingConfig and isolated upload dir."""
    upload_dir = tmp_path / "uploads"
    upload_dir.mkdir(parents=True, exist_ok=True)
    flask_app = create_app(
        "testing",
        config_overrides={"UPLOAD_FOLDER": str(upload_dir)},
    )
    with flask_app.app_context():
        db.create_all()
        yield flask_app
        db.session.remove()
        db.drop_all()


@pytest.fixture
def client(app):
    """Provide a Flask test client."""
    return app.test_client()
