import os
import tempfile
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

# Configure test environment before importing app modules
_tmp_dir = tempfile.mkdtemp(prefix="pdf2audio_test_")
os.environ["ENVIRONMENT"] = "test"
os.environ["DATABASE_URL"] = f"sqlite:///{Path(_tmp_dir) / 'test.db'}"
os.environ["LOCAL_STORAGE_PATH"] = str(Path(_tmp_dir) / "storage")
os.environ["SECRET_KEY"] = "test-secret-key-at-least-32-characters-long"

from app.core.config import get_settings  # noqa: E402

get_settings.cache_clear()

from app.core.rate_limit import rate_limiter  # noqa: E402
from app.db.base import Base  # noqa: E402
from app.db.session import engine  # noqa: E402
from app.main import app  # noqa: E402


@pytest.fixture(autouse=True)
def reset_db():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    rate_limiter.reset()
    yield


@pytest.fixture()
def client():
    with TestClient(app) as c:
        yield c
