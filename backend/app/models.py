"""De tabellen. Hoogtes zijn fracties van het glas: 0 is de bodem, 1 is de rand."""

from datetime import UTC, datetime
from uuid import uuid7

from sqlalchemy import DateTime, Dialect
from sqlalchemy.types import TypeDecorator
from sqlmodel import Field, SQLModel


def now() -> datetime:
    return datetime.now(UTC)


def new_id() -> str:
    return str(uuid7())


def photo_url(photo_id: str) -> str:
    return f"/api/v1/photos/{photo_id}"


def photo_urls(photo_id: str) -> dict[str, str]:
    url = photo_url(photo_id)
    return {"photo_url": url, "thumb_url": f"{url}/small"}


class UtcDateTime(TypeDecorator[datetime]):
    """SQLite bewaart geen tijdzone. Alles gaat er als UTC in en komt er zo uit."""

    impl = DateTime
    cache_ok = True

    def process_bind_param(
        self, value: datetime | None, dialect: Dialect
    ) -> datetime | None:
        return value.astimezone(UTC).replace(tzinfo=None) if value else None

    def process_result_value(
        self, value: datetime | None, dialect: Dialect
    ) -> datetime | None:
        return value.replace(tzinfo=UTC) if value else None


class User(SQLModel, table=True):
    __tablename__ = "users"

    id: str = Field(default_factory=new_id, primary_key=True)
    name: str
    email: str = Field(unique=True)
    code: str = Field(unique=True)
    """Het ID waarmee vrienden je toevoegen, bijvoorbeeld K7QM3XRT."""
    password_hash: str
    photo_id: str | None = None
    created_at: datetime = Field(default_factory=now, sa_type=UtcDateTime)

    @property
    def photo_url(self) -> str | None:
        return photo_url(self.photo_id) if self.photo_id else None


class LoginSession(SQLModel, table=True):
    __tablename__ = "login_sessions"

    token_hash: str = Field(primary_key=True)
    user_id: str = Field(foreign_key="users.id", index=True)
    expires_at: datetime = Field(sa_type=UtcDateTime)


class Friendship(SQLModel, table=True):
    """Elke vriendschap staat er twee keer in, één keer langs elke kant."""

    __tablename__ = "friendships"

    user_id: str = Field(foreign_key="users.id", primary_key=True)
    friend_id: str = Field(foreign_key="users.id", primary_key=True)
    created_at: datetime = Field(default_factory=now, sa_type=UtcDateTime)


class Group(SQLModel, table=True):
    __tablename__ = "groups"

    id: str = Field(default_factory=new_id, primary_key=True)
    name: str
    owner_id: str | None = Field(foreign_key="users.id")
    """Leeg als die speler zijn account gewist heeft."""
    created_at: datetime = Field(default_factory=now, sa_type=UtcDateTime)


class Membership(SQLModel, table=True):
    __tablename__ = "memberships"

    group_id: str = Field(foreign_key="groups.id", primary_key=True)
    user_id: str = Field(foreign_key="users.id", primary_key=True, index=True)
    joined_at: datetime = Field(default_factory=now, sa_type=UtcDateTime)


class Glass(SQLModel, table=True):
    __tablename__ = "glasses"

    id: str = Field(default_factory=new_id, primary_key=True)
    group_id: str = Field(foreign_key="groups.id", index=True)
    brand: str
    line: float
    top: float
    bottom: float
    photo_id: str = Field(unique=True)
    added_by: str = Field(foreign_key="users.id")
    created_at: datetime = Field(default_factory=now, sa_type=UtcDateTime)


class Split(SQLModel, table=True):
    """Merk en lijn staan er zelf in, zodat een oude score altijd blijft kloppen."""

    __tablename__ = "splits"

    id: str = Field(default_factory=new_id, primary_key=True)
    group_id: str = Field(foreign_key="groups.id", index=True)
    glass_id: str | None = Field(foreign_key="glasses.id")
    """Leeg als het glas intussen gewist is."""
    user_id: str = Field(foreign_key="users.id", index=True)
    brand: str
    line: float
    level: float
    adjusted: bool
    score: float
    top: float
    bottom: float
    photo_id: str = Field(unique=True)
    created_at: datetime = Field(default_factory=now, sa_type=UtcDateTime)
