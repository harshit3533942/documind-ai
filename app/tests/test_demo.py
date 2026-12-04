""""Try the demo": temporary accounts with a sample document, purged after DEMO_TTL_HOURS."""

import uuid
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace

import pytest
from sqlalchemy import func, select, update

from app.core import rate_limit
from app.core.config import get_settings
from app.models import Document, DocumentChunk, User
from app.services import demo_service
from app.services.chunking_service import ChunkingConfig, TextChunker
from app.services.demo_service import SAMPLE_FILENAME, purge_expired_demo_users
from app.services.document_processing_service import DocumentProcessor

DEMO = "/api/v1/auth/demo"


@pytest.fixture
def demo_on(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(get_settings(), "demo_enabled", True)


def start_demo(client) -> dict[str, str]:
    resp = client.post(DEMO)
    assert resp.status_code == 201, resp.text
    assert get_settings().refresh_cookie_name in resp.cookies  # logged in like /login
    return {"Authorization": f"Bearer {resp.json()['access_token']}"}


def test_demo_is_off_unless_enabled(client) -> None:
    assert client.post(DEMO).status_code == 404


def test_demo_creates_a_verified_temporary_account_with_the_sample(client, db_session, task_queue, demo_on) -> None:
    h = start_demo(client)
    me = client.get("/api/v1/auth/me", headers=h).json()
    assert me["is_demo"] is True and me["name"] == "Demo user" and me["email_verified_at"] is not None

    user = db_session.get(User, uuid.UUID(me["id"]))
    s = get_settings()
    assert (user.quota_max_documents, user.quota_max_storage_mb, user.quota_max_questions_per_day) == (
        s.demo_quota_documents, s.demo_quota_storage_mb, s.demo_quota_questions_per_day)

    [doc] = client.get("/api/v1/documents", headers=h).json()["items"]
    assert doc["filename"] == SAMPLE_FILENAME and doc["source_type"] == "md"
    assert [str(i) for i, _ in task_queue.enqueued] == [doc["id"]]  # processed by the worker like any upload


def test_sample_document_is_processed_into_searchable_chunks(client, db_session, storage, fake_embedder, demo_on) -> None:
    h = start_demo(client)
    [doc] = client.get("/api/v1/documents", headers=h).json()["items"]
    processor = DocumentProcessor(db_session, storage, TextChunker(ChunkingConfig(60, 10)), embedder=fake_embedder)
    assert processor.process(uuid.UUID(doc["id"])).status == "completed"
    contents = " ".join(db_session.scalars(select(DocumentChunk.content)).all())
    assert "immutable" in contents and "trailing comma" in contents


def test_every_visitor_gets_a_separate_account(client, demo_on) -> None:
    alice, bob = start_demo(client), start_demo(client)
    a, b = (client.get("/api/v1/auth/me", headers=h).json() for h in (alice, bob))
    assert a["id"] != b["id"]
    [alice_doc] = client.get("/api/v1/documents", headers=alice).json()["items"]
    assert client.get(f"/api/v1/documents/{alice_doc['id']}", headers=bob).status_code == 404


def test_nobody_can_register_on_the_demo_domain(client) -> None:
    resp = client.post("/api/v1/auth/register",
                       json={"name": "X", "email": "demo-1@demo.example.com", "password": "password123"})
    assert resp.status_code == 422


def test_missing_sample_still_gives_a_working_demo(client, monkeypatch, demo_on) -> None:
    monkeypatch.setattr(demo_service, "SAMPLE_PATH", demo_service.SAMPLE_PATH.with_name("missing.txt"))
    h = start_demo(client)
    assert client.get("/api/v1/documents", headers=h).json()["items"] == []


def test_demo_is_rate_limited_per_ip(client, monkeypatch, demo_on) -> None:
    monkeypatch.setattr(get_settings(), "rate_limit_enabled", True)
    monkeypatch.setattr(get_settings(), "rate_limit_demo_per_ip", 1)
    monkeypatch.setattr(rate_limit, "time", SimpleNamespace(time=lambda: 3600 * 500_000 + 20.0))  # fixed window
    start_demo(client)
    assert client.post(DEMO).status_code == 429


def test_expired_demo_accounts_are_purged_with_their_files(client, db_session, storage, create_user, demo_on) -> None:
    fresh = client.get("/api/v1/auth/me", headers=start_demo(client)).json()["id"]
    old = client.get("/api/v1/auth/me", headers=start_demo(client)).json()["id"]
    regular = create_user("old-user@example.com")
    two_days_ago = datetime.now(UTC) - timedelta(days=2)
    db_session.execute(update(User).where(User.id.in_([old, regular.id])).values(created_at=two_days_ago))
    old_key = db_session.scalar(select(Document.storage_key).where(Document.user_id == old))
    assert storage.exists(old_key)

    assert purge_expired_demo_users(db_session, storage) == 1
    remaining = set(db_session.scalars(select(User.id)).all())
    assert old not in {str(i) for i in remaining} and fresh in {str(i) for i in remaining} and regular.id in remaining
    assert db_session.scalar(select(func.count()).select_from(Document).where(Document.user_id == old)) == 0
    assert not storage.exists(old_key)
    assert purge_expired_demo_users(db_session, storage) == 0


def test_purge_keeps_going_when_a_file_cannot_be_removed(client, db_session, storage, monkeypatch, demo_on) -> None:
    old = client.get("/api/v1/auth/me", headers=start_demo(client)).json()["id"]
    db_session.execute(update(User).where(User.id == old).values(created_at=datetime.now(UTC) - timedelta(days=2)))

    def broken_delete(key: str) -> bool:
        raise OSError("disk busy")

    monkeypatch.setattr(storage, "delete", broken_delete)
    assert purge_expired_demo_users(db_session, storage) == 1  # account gone; only an orphan file is left


def test_purge_task_uses_session_factory(client, db_session, storage, monkeypatch, demo_on) -> None:
    from app.tasks import maintenance_tasks

    old = client.get("/api/v1/auth/me", headers=start_demo(client)).json()["id"]
    db_session.execute(update(User).where(User.id == old).values(created_at=datetime.now(UTC) - timedelta(days=2)))
    monkeypatch.setattr(maintenance_tasks, "_session_factory", lambda: db_session)
    monkeypatch.setattr(maintenance_tasks, "get_storage", lambda: storage)
    monkeypatch.setattr(db_session, "close", lambda: None)
    assert maintenance_tasks.purge_demo_users_task.run() == 1
