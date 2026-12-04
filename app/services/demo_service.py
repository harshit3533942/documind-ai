""""Try the demo": a throw-away account that lives for ONE browser session.

* create_demo_user() - a NEW, EMPTY account per visitor. It has no documents and
  no history, and it is never linked to anybody's login: the visitor only sees
  what they upload during this session (every query is filtered by owner, as
  for any user). Small quotas bound the LLM cost; the random password is never
  shown, so nobody can log in to it.
* demo_token() - the demo's only credential: an access token valid for
  DEMO_SESSION_MINUTES, kept in the page's memory. There is NO refresh cookie,
  so the demo cannot touch the browser's normal login session, and reloading
  or closing the tab ends it.
* delete_demo_user() - called when the visitor ends the demo (log out, tab
  closed): the account, its documents, chunks, conversations and files are
  deleted immediately.
* purge_expired_demo_users() - safety net (beat task): deletes demo accounts
  whose session has expired, e.g. when the tab was closed without notice.

Demo accounts are recognised by their email domain (DEMO_EMAIL_DOMAIN), which
public registration rejects.
"""

import secrets
import uuid
from collections.abc import Sequence
from datetime import UTC, datetime, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.exceptions import NotFoundError
from app.core.logging import get_logger
from app.core.security import create_access_token, hash_password
from app.models import Document, User
from app.repositories.user_repository import UserRepository
from app.schemas.auth import Token
from app.schemas.user import DEMO_EMAIL_DOMAIN
from app.services import cache_service
from app.services.storage_service import LocalStorage

logger = get_logger(__name__)

DEMO_NAME = "Demo user"


def create_demo_user(db: Session) -> User:
    settings = get_settings()
    if not settings.demo_enabled:
        raise NotFoundError("The demo is not available")

    # Hash BEFORE touching the database (slow on purpose; see AuthService.register).
    hashed = hash_password(secrets.token_urlsafe(32))
    user = UserRepository(db).create(
        name=DEMO_NAME, email=f"demo-{uuid.uuid4().hex[:16]}@{DEMO_EMAIL_DOMAIN}", hashed_password=hashed
    )
    user.email_verified_at = datetime.now(UTC)  # no "confirm your email" nag for a throw-away account
    user.quota_max_documents = settings.demo_quota_documents
    user.quota_max_storage_mb = settings.demo_quota_storage_mb
    user.quota_max_questions_per_day = settings.demo_quota_questions_per_day
    db.commit()
    logger.info("Demo user created id=%s", user.id)
    return user


def demo_token(user: User) -> Token:
    minutes = get_settings().demo_session_minutes
    return Token(
        access_token=create_access_token(user.id, user.role.value, expires_minutes=minutes), expires_in=minutes * 60
    )


def delete_demo_user(db: Session, storage: LocalStorage, user: User) -> None:
    _delete(db, storage, [user])
    logger.info("Demo session ended, user %s deleted", user.id)


def purge_expired_demo_users(db: Session, storage: LocalStorage, *, now: datetime | None = None) -> int:
    cutoff = (now or datetime.now(UTC)) - timedelta(minutes=get_settings().demo_session_minutes)
    users = db.scalars(
        select(User).where(User.email.like(f"%@{DEMO_EMAIL_DOMAIN}"), User.created_at < cutoff)
    ).all()
    _delete(db, storage, users)
    return len(users)


def _delete(db: Session, storage: LocalStorage, users: Sequence[User]) -> None:
    if not users:
        return
    ids = [u.id for u in users]
    keys = db.scalars(select(Document.storage_key).where(Document.user_id.in_(ids))).all()
    for user in users:
        db.delete(user)  # documents, chunks, conversations, tokens: ON DELETE CASCADE
    db.commit()  # DB first: a failed file delete only leaves an orphan file
    for user_id in ids:
        cache_service.bump_document_version(user_id)  # cached answers of this user can never be served again
    for key in keys:
        try:
            storage.delete(key)
        except OSError:
            logger.exception("Demo file %s could not be removed", key)
