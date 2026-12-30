from datetime import timedelta

from fastapi import APIRouter, HTTPException, Request, Response
from sqlalchemy.exc import IntegrityError
from sqlmodel import Session, col, delete, select

from app.deps import (
    COOKIE,
    Db,
    Login,
    MeDep,
    PasswordSlot,
    Photos,
    SettingsDep,
    Visitor,
    set_cookie,
)
from app.erase import erase_account
from app.models import LoginSession, User, now
from app.routes.uploads import change_photo
from app.schemas import Credentials, MePublic, NewAccount, Password
from app.security import (
    Throttle,
    hash_password,
    hash_token,
    new_code,
    new_token,
    password_matches,
)
from app.settings import Settings

router = APIRouter(prefix="/auth", tags=["account"])

RENEW_AFTER = timedelta(days=30)


def _log_in(
    request: Request, response: Response, db: Session, settings: Settings, user: User
) -> None:
    token = new_token()
    db.exec(delete(LoginSession).where(col(LoginSession.expires_at) <= now()))
    db.add(
        LoginSession(
            token_hash=hash_token(token),
            user_id=user.id,
            expires_at=now() + settings.session_length,
        )
    )
    db.commit()
    set_cookie(request, response, settings, token)


def _forget_here(response: Response) -> None:
    """Ook de foto's, want die bewaart de browser anders een jaar."""
    response.delete_cookie(COOKIE)
    response.headers["clear-site-data"] = '"cache"'


@router.post(
    "/register", status_code=201, response_model=MePublic, dependencies=[PasswordSlot]
)
def register(
    account: NewAccount,
    request: Request,
    response: Response,
    db: Db,
    visitor: Visitor,
    settings: SettingsDep,
) -> User:
    throttle: Throttle = request.app.state.new_accounts
    if not throttle.allow(visitor):
        raise HTTPException(429, "Er zijn hier net veel accounts gemaakt. Wacht een uur.")
    if db.exec(select(User).where(col(User.email) == account.email)).first():
        raise HTTPException(409, "Er bestaat al een account met dit e-mailadres.")
    user = User(
        name=account.name,
        email=account.email,
        code=new_code(),
        password_hash=hash_password(account.password),
    )
    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        # Twee keer tegelijk verstuurd: de database liet er één door.
        raise HTTPException(
            409, "Er bestaat al een account met dit e-mailadres."
        ) from None
    _log_in(request, response, db, settings, user)
    return user


def _check_password(
    request: Request, db: Session, visitor: str, email: str, password: str
) -> User | None:
    # Eén limiet per account, en een ruimere per bezoeker voor wie accounts afloopt.
    per_visitor: Throttle = request.app.state.login_attempts
    per_account: Throttle = request.app.state.failed_logins
    key = f"{visitor} {email}"
    if not (per_visitor.allow(visitor) and per_account.allow(key)):
        raise HTTPException(
            429, "Te veel pogingen. Probeer het over een kwartier opnieuw."
        )
    user = db.exec(select(User).where(col(User.email) == email)).first()
    if not password_matches(password, user.password_hash if user else None):
        return None
    per_account.clear(key)
    return user


@router.post("/login", response_model=MePublic, dependencies=[PasswordSlot])
def login(
    credentials: Credentials,
    request: Request,
    response: Response,
    db: Db,
    visitor: Visitor,
    settings: SettingsDep,
) -> User:
    user = _check_password(request, db, visitor, credentials.email, credentials.password)
    if not user:
        raise HTTPException(401, "Dit e-mailadres of wachtwoord klopt niet.")
    _log_in(request, response, db, settings, user)
    return user


@router.post("/logout", status_code=204)
def logout(request: Request, response: Response, db: Db) -> None:
    token = request.cookies.get(COOKIE)
    if token:
        db.exec(
            delete(LoginSession).where(col(LoginSession.token_hash) == hash_token(token))
        )
        db.commit()
    _forget_here(response)


@router.delete("/sessions", status_code=204)
def logout_everywhere(response: Response, me: MeDep, db: Db) -> None:
    """Voor wie een gsm verliest: een sessie blijft anders een jaar geldig."""
    db.exec(delete(LoginSession).where(col(LoginSession.user_id) == me.id))
    db.commit()
    _forget_here(response)


@router.get("/me", response_model=MePublic)
def me(
    request: Request,
    response: Response,
    current: Login,
    user: MeDep,
    db: Db,
    settings: SettingsDep,
) -> User:
    # Wie blijft spelen, hoeft nooit opnieuw in te loggen.
    if current.expires_at < now() + settings.session_length - RENEW_AFTER:
        current.expires_at = now() + settings.session_length
        db.add(current)
        db.commit()
        set_cookie(request, response, settings, request.cookies[COOKIE])
    return user


@router.delete("/me/photo", response_model=MePublic)
def remove_photo(user: MeDep, db: Db, photos: Photos) -> User:
    return change_photo(db, photos, user, None)


@router.post("/me/code", response_model=MePublic)
def change_code(me: MeDep, db: Db) -> User:
    """Wie je oude ID heeft, kan je daarna niet meer toevoegen."""
    me.code = new_code()
    db.add(me)
    db.commit()
    return me


@router.post("/me/delete", status_code=204, dependencies=[PasswordSlot])
def delete_account(
    body: Password,
    request: Request,
    response: Response,
    me: MeDep,
    db: Db,
    visitor: Visitor,
    photos: Photos,
) -> None:
    """Vraagt het wachtwoord, want op een gevonden gsm ben je al ingelogd."""
    if not _check_password(request, db, visitor, me.email, body.password):
        raise HTTPException(403, "Dit wachtwoord klopt niet.")
    erase_account(db, photos, me.id)
    _forget_here(response)
