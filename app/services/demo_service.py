""""Try the demo": temporary accounts with a sample document.

* create_demo_user() - a NEW account per visitor, so every visitor gets the same
  strict per-user isolation as a registered user (no shared demo account whose
  uploads everyone could read). Verified at once, small quotas (bounded LLM
  cost), a random password nobody knows, and the sample notes uploaded through
  the normal pipeline (Markdown -> PDF -> worker -> chunks + embeddings).
* purge_expired_demo_users() - hourly beat task: deletes demo accounts older
  than DEMO_TTL_HOURS. Their documents, chunks, conversations and tokens go
  with them (ON DELETE CASCADE); the files are removed from storage.

Demo accounts are recognised by their email domain (DEMO_EMAIL_DOMAIN), which
public registration rejects.
"""

import io
import secrets
import uuid
from datetime import UTC, datetime, timedelta
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.exceptions import NotFoundError
from app.core.logging import get_logger
from app.core.security import hash_password
from app.models import Document, User
from app.repositories.user_repository import UserRepository
from app.schemas.user import DEMO_EMAIL_DOMAIN
from app.services.document_service import DocumentService
from app.services.storage_service import LocalStorage
from app.services.task_queue import TaskQueue

logger = get_logger(__name__)

# Stored as .txt because the Docker build context excludes *.md files; it is
# uploaded under a .md name so it is rendered as Markdown (headings, code).
SAMPLE_PATH = Path(__file__).resolve().parent.parent / "assets" / "demo_python_notes.txt"
SAMPLE_FILENAME = "Python_Basics_Sample_Notes.md"
DEMO_NAME = "Demo user"


def create_demo_user(db: Session, storage: LocalStorage, queue: TaskQueue | None) -> User:
    settings = get_settings()
    if not settings.demo_enabled:
        raise NotFoundError("The demo is not available")

    # Hash BEFORE touching the database (slow on purpose; see AuthService.register).
    hashed = hash_password(secrets.token_urlsafe(32))
    user = UserRepository(db).create(
        name=DEMO_NAME, email=f"demo-{uuid.uuid4().hex[:16]}@{DEMO_EMAIL_DOMAIN}", hashed_password=hashed
    )
    user.email_verified_at = datetime.now(UTC)
    user.quota_max_documents = settings.demo_quota_documents
    user.quota_max_storage_mb = settings.demo_quota_storage_mb
    user.quota_max_questions_per_day = settings.demo_quota_questions_per_day
    db.commit()

    try:
        DocumentService(db, storage, queue).upload(
            user, stream=io.BytesIO(SAMPLE_PATH.read_bytes()), filename=SAMPLE_FILENAME, content_type="text/markdown"
        )
    except Exception:
        # The account still works (the visitor can upload a file); never fail the demo for this.
        logger.exception("Demo user %s created, but the sample document could not be added", user.id)
    logger.info("Demo user created id=%s", user.id)
    return user


def purge_expired_demo_users(db: Session, storage: LocalStorage, *, now: datetime | None = None) -> int:
    cutoff = (now or datetime.now(UTC)) - timedelta(hours=get_settings().demo_ttl_hours)
    users = db.scalars(
        select(User).where(User.email.like(f"%@{DEMO_EMAIL_DOMAIN}"), User.created_at < cutoff)
    ).all()
    if not users:
        return 0
    keys = db.scalars(select(Document.storage_key).where(Document.user_id.in_([u.id for u in users]))).all()
    for user in users:
        db.delete(user)  # documents, chunks, conversations, tokens: ON DELETE CASCADE
    db.commit()  # DB first: a failed file delete only leaves an orphan file
    for key in keys:
        try:
            storage.delete(key)
        except OSError:
            logger.exception("Expired demo file %s could not be removed", key)
    return len(users)
