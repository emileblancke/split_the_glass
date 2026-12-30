from collections.abc import AsyncIterator, Iterator
from typing import Annotated

from fastapi import Depends, HTTPException, Request, Response
from sqlmodel import Session, col, select

from app.models import Group, LoginSession, Membership, User, now
from app.photos import PhotoStore
from app.security import hash_token, visitor_key
from app.settings import Settings

COOKIE = "split_session"


def get_settings(request: Request) -> Settings:
    return request.app.state.settings


def get_db(request: Request) -> Iterator[Session]:
    # Na het opslaan blijven de velden gevuld, zodat we ze meteen kunnen teruggeven.
    with Session(request.app.state.engine, expire_on_commit=False) as session:
        yield session


def get_photos(request: Request) -> PhotoStore:
    return request.app.state.photos


Photos = Annotated[PhotoStore, Depends(get_photos)]
SettingsDep = Annotated[Settings, Depends(get_settings)]
Db = Annotated[Session, Depends(get_db)]


def set_cookie(
    request: Request, response: Response, settings: Settings, token: str
) -> None:
    response.set_cookie(
        COOKIE,
        token,
        max_age=int(settings.session_length.total_seconds()),
        httponly=True,
        samesite="lax",
        # De tunnel geeft door dat de bezoeker via https komt.
        secure=request.url.scheme == "https",
    )


def get_login(request: Request, db: Db) -> LoginSession:
    token = request.cookies.get(COOKIE)
    login = db.get(LoginSession, hash_token(token)) if token else None
    if not login or login.expires_at <= now():
        raise HTTPException(401, "Je bent niet ingelogd.")
    return login


Login = Annotated[LoginSession, Depends(get_login)]


def get_me(login: Login, db: Db) -> User:
    user = db.get(User, login.user_id)
    if not user:
        raise HTTPException(401, "Je bent niet ingelogd.")
    return user


MeDep = Annotated[User, Depends(get_me)]


def get_group(group_id: str, me: MeDep, db: Db) -> Group:
    """Een groep bestaat alleen voor haar leden."""
    group = db.exec(
        select(Group)
        .join(Membership, col(Membership.group_id) == col(Group.id))
        .where(col(Group.id) == group_id, col(Membership.user_id) == me.id)
    ).first()
    if not group:
        raise HTTPException(404, "Deze groep bestaat niet.")
    return group


GroupDep = Annotated[Group, Depends(get_group)]


def get_visitor(request: Request) -> str:
    # Achter de tunnel zet Cloudflare hier het echte adres van de bezoeker in.
    direct = request.client.host if request.client else ""
    return visitor_key(request.headers.get("cf-connecting-ip", direct))


Visitor = Annotated[str, Depends(get_visitor)]


def limit_uploads(
    request: Request, me: MeDep, visitor: Visitor, settings: SettingsDep
) -> None:
    """Zo kan niemand in zijn eentje de opslag vullen."""
    if not request.app.state.uploads.allow(me.id):
        raise HTTPException(
            429,
            f"Je hebt vandaag al {settings.max_photos_per_day} foto's genomen. "
            "Morgen kan je er weer nemen.",
        )
    if not request.app.state.uploads_per_visitor.allow(visitor):
        raise HTTPException(
            429,
            "Op dit netwerk zijn vandaag al heel veel foto's genomen. "
            "Morgen kan het weer, of probeer het via een ander netwerk.",
        )


async def _slot() -> AsyncIterator[None]:
    yield


# Wie moet wachten, bezet zo geen thread. Anders ligt bij drukte de hele app stil.
# Twee foto's tegelijk, want elke pixel van een foto staat even in het geheugen.
PhotoSlot = Depends(_slot, scope="function", max_concurrency=2)
# Elke berekening van een wachtwoord kost met opzet 64 MB geheugen.
PasswordSlot = Depends(_slot, scope="function", max_concurrency=4)
