"""Pydantic schemas = the API contract.

Separate *input* and *output* models: UserCreate accepts a password, UserRead
never contains it. Returning ORM objects directly risks leaking
hashed_password - response_model=UserRead makes that impossible.
"""

import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field, computed_field, field_validator

from app.models.enums import UserRole

# Temporary "Try the demo" accounts live on this reserved domain (RFC 2606: it
# has no real mailboxes). Nobody can register with it, so the hourly clean-up
# can safely delete every expired account on it.
DEMO_EMAIL_DOMAIN = "demo.example.com"


def is_demo_email(email: str) -> bool:
    return email.lower().endswith("@" + DEMO_EMAIL_DOMAIN)


def check_password_strength(v: str) -> str:
    if not any(c.isalpha() for c in v) or not any(c.isdigit() for c in v):
        raise ValueError("Password must contain at least one letter and one digit")
    return v


class UserCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    email: EmailStr
    # max_length guards against "long password" DoS (hashing 1 MB strings is slow).
    password: str = Field(min_length=8, max_length=128)

    @field_validator("name")
    @classmethod
    def strip_name(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("Name cannot be blank")
        return v

    @field_validator("email")
    @classmethod
    def normalise_email(cls, v: str) -> str:
        v = v.strip().lower()
        if is_demo_email(v):
            raise ValueError("This email domain is reserved for demo accounts")
        return v

    @field_validator("password")
    @classmethod
    def password_strength(cls, v: str) -> str:
        return check_password_strength(v)


class UserRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)  # build from ORM objects

    id: uuid.UUID
    name: str
    email: EmailStr
    role: UserRole
    is_active: bool
    email_verified_at: datetime | None = None
    created_at: datetime

    @computed_field  # type: ignore[prop-decorator]
    @property
    def is_demo(self) -> bool:
        """Throw-away "Try the demo" account (deleted when its browser session ends)."""
        return is_demo_email(self.email)
