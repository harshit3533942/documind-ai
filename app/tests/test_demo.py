""""Try the demo": an empty throw-away account for one browser session.

What must hold:
* a demo starts EMPTY and never sees anybody's documents or data
* it is independent of the normal login: no refresh cookie, and an existing
  login session in the same browser keeps working
* ending the demo (or its expiry) deletes the account and everything uploaded
"""

import uuid
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace

import pytest
from sqlalchemy import func, select, update

from app.core import rate_limit
from app.core.config import get_settings
from app.core.security import decode_access_token
from app.models import Conversation, Document, DocumentChunk, User
from app.services.demo_service import purge_expired_demo_users
from app.tests import pdf_factory
from app.tests.conftest import TEST_PASSWORD

DEMO = "/api/v1/auth/demo"
ME = "/api/v1/auth/me"
DOCS = "/api/v1/documents"


@pytest.fixture
def demo_on(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(get_settings(), "demo_enabled", True)


def start_demo(client) -> dict[str, str]:
    resp = client.post(DEMO)
    assert resp.status_code == 201, resp.text
    return {"Authorization": f"Bearer {resp.json()['access_token']}"}


def upload(client, headers, name: str = "mine.pdf", text: str = "Tuples are immutable sequences.") -> str:
    resp = client.post(DOCS, headers=headers, files={"file": (name, pdf_factory.text_pdf([text]), "application/pdf")})
    assert resp.status_code == 201, resp.text
    return resp.json()["id"]


def demo_user_id(client, headers) -> uuid.UUID:
    return uuid.UUID(client.get(ME, headers=headers).json()["id"])


def test_demo_is_off_unless_enabled(client) -> None:
    assert client.post(DEMO).status_code == 404


def test_demo_starts_empty_with_no_user_data(client, db_session, demo_on) -> None:
    h = start_demo(client)
    me = client.get(ME, headers=h).json()
    assert me["is_demo"] is True and me["name"] == "Demo user" and me["email_verified_at"] is not None
    assert client.get(DOCS, headers=h).json()["items"] == []            # no sample, nothing pre-loaded
    assert client.get("/api/v1/conversations", headers=h).json()["items"] == []
    user = db_session.get(User, uuid.UUID(me["id"]))
    s = get_settings()
    assert (user.quota_max_documents, user.quota_max_storage_mb, user.quota_max_questions_per_day) == (
        s.demo_quota_documents, s.demo_quota_storage_mb, s.demo_quota_questions_per_day)


def test_demo_never_sees_documents_of_real_users_or_other_demos(client, create_user, auth_headers, demo_on) -> None:
    create_user("owner@example.com")
    owner = auth_headers("owner@example.com")
    owner_doc = upload(client, owner, "private.pdf", "Salary details of the owner.")
    first = start_demo(client)
    first_doc = upload(client, first)

    second = start_demo(client)
    assert client.get(DOCS, headers=second).json()["items"] == []
    for doc_id in (owner_doc, first_doc):
        assert client.get(f"{DOCS}/{doc_id}", headers=second).status_code == 404
    assert client.get(DOCS, headers=first).json()["total"] == 1   # only its own upload


def test_demo_sets_no_refresh_cookie_and_leaves_a_login_session_alone(client, create_user, demo_on) -> None:
    create_user("real@example.com")
    login = client.post("/api/v1/auth/login", data={"username": "real@example.com", "password": TEST_PASSWORD})
    cookie_name = get_settings().refresh_cookie_name
    real_cookie = login.cookies.get(cookie_name) or client.cookies.get(cookie_name)
    assert real_cookie

    resp = client.post(DEMO)
    assert cookie_name not in resp.cookies                         # the demo has no session to restore
    assert client.cookies.get(cookie_name) == real_cookie          # the real login session is untouched
    refreshed = client.post("/api/v1/auth/refresh", headers={"X-Requested-With": "fetch"})
    assert refreshed.status_code == 200
    assert client.get(ME, headers={"Authorization": f"Bearer {refreshed.json()['access_token']}"}).json()["email"] == "real@example.com"


def test_demo_token_lasts_one_demo_session(client, demo_on) -> None:
    resp = client.post(DEMO).json()
    minutes = get_settings().demo_session_minutes
    claims = decode_access_token(resp["access_token"])
    assert resp["expires_in"] == minutes * 60 and claims["exp"] - claims["iat"] == minutes * 60


def test_ending_the_demo_deletes_the_account_and_its_upload(client, db_session, storage, demo_on) -> None:
    h = start_demo(client)
    user_id = demo_user_id(client, h)
    doc_id = upload(client, h)
    key = db_session.scalar(select(Document.storage_key).where(Document.id == uuid.UUID(doc_id)))
    assert storage.exists(key)

    assert client.delete(DEMO, headers=h).status_code == 204
    assert db_session.get(User, user_id) is None
    assert db_session.scalar(select(func.count()).select_from(Document).where(Document.user_id == user_id)) == 0
    assert db_session.scalar(select(func.count()).select_from(DocumentChunk).where(DocumentChunk.user_id == user_id)) == 0
    assert db_session.scalar(select(func.count()).select_from(Conversation).where(Conversation.user_id == user_id)) == 0
    assert not storage.exists(key)
    assert client.get(ME, headers=h).status_code == 401           # the demo token is dead too


def test_a_real_account_cannot_be_deleted_through_the_demo_endpoint(client, create_user, auth_headers, demo_on) -> None:
    create_user("real@example.com")
    h = auth_headers("real@example.com")
    assert client.delete(DEMO, headers=h).status_code == 403
    assert client.get(ME, headers=h).status_code == 200


def test_nobody_can_register_on_the_demo_domain(client) -> None:
    resp = client.post("/api/v1/auth/register",
                       json={"name": "X", "email": "demo-1@demo.example.com", "password": "password123"})
    assert resp.status_code == 422


def test_demo_is_rate_limited_per_ip(client, monkeypatch, demo_on) -> None:
    monkeypatch.setattr(get_settings(), "rate_limit_enabled", True)
    monkeypatch.setattr(get_settings(), "rate_limit_demo_per_ip", 1)
    monkeypatch.setattr(rate_limit, "time", SimpleNamespace(time=lambda: 3600 * 500_000 + 20.0))  # fixed window
    start_demo(client)
    assert client.post(DEMO).status_code == 429


def test_expired_demo_sessions_are_purged_with_their_files(client, db_session, storage, create_user, demo_on) -> None:
    fresh = start_demo(client)
    old = start_demo(client)
    fresh_id, old_id = demo_user_id(client, fresh), demo_user_id(client, old)
    upload(client, old)
    regular = create_user("old-user@example.com")
    expired = datetime.now(UTC) - timedelta(minutes=get_settings().demo_session_minutes + 1)
    db_session.execute(update(User).where(User.id.in_([old_id, regular.id])).values(created_at=expired))
    old_key = db_session.scalar(select(Document.storage_key).where(Document.user_id == old_id))

    assert purge_expired_demo_users(db_session, storage) == 1
    remaining = set(db_session.scalars(select(User.id)).all())
    assert old_id not in remaining and fresh_id in remaining and regular.id in remaining  # real users never purged
    assert not storage.exists(old_key)
    assert purge_expired_demo_users(db_session, storage) == 0


def test_purge_keeps_going_when_a_file_cannot_be_removed(client, db_session, storage, monkeypatch, demo_on) -> None:
    h = start_demo(client)
    user_id = demo_user_id(client, h)
    upload(client, h)
    db_session.execute(update(User).where(User.id == user_id).values(created_at=datetime.now(UTC) - timedelta(days=1)))

    def broken_delete(key: str) -> bool:
        raise OSError("disk busy")

    monkeypatch.setattr(storage, "delete", broken_delete)
    assert purge_expired_demo_users(db_session, storage) == 1  # account gone; only an orphan file is left


def test_purge_task_uses_session_factory(client, db_session, storage, monkeypatch, demo_on) -> None:
    from app.tasks import maintenance_tasks

    user_id = demo_user_id(client, start_demo(client))
    db_session.execute(update(User).where(User.id == user_id).values(created_at=datetime.now(UTC) - timedelta(days=1)))
    monkeypatch.setattr(maintenance_tasks, "_session_factory", lambda: db_session)
    monkeypatch.setattr(maintenance_tasks, "get_storage", lambda: storage)
    monkeypatch.setattr(db_session, "close", lambda: None)
    assert maintenance_tasks.purge_demo_users_task.run() == 1
