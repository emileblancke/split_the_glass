from datetime import timedelta
from threading import Lock

from fastapi import APIRouter, HTTPException, Request, Response, UploadFile
from sqlalchemy.exc import IntegrityError
from sqlmodel import Session, col, delete, select

from app.deps import (
    COOKIE,
    Db,
    Login,
    MeDep,
    Photos,
    SettingsDep,
    Uploads,
    set_cookie,
)
from app.models import LoginSession, User, now
from app.photos import PhotoStore
from app.schemas import Credentials, MePublic, NewAccount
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
# In de app is een profielfoto nooit groter dan 112 pixels, op een scherp scherm 320.
PROFILE_PHOTO_SIDE = 320
_changing_photo = Lock()


def _client(request: Request) -> str:
    # Achter de tunnel zet Cloudflare hier het echte adres van de bezoeker in.
    direct = request.client.host if request.client else ""
    return request.headers.get("cf-connecting-ip", direct)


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


@router.post("/register", status_code=201, response_model=MePublic)
def register(
    account: NewAccount,
    request: Request,
    response: Response,
    db: Db,
    settings: SettingsDep,
) -> User:
    throttle: Throttle = request.app.state.new_accounts
    if not throttle.allow(_client(request)):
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


@router.post("/login", response_model=MePublic)
def login(
    credentials: Credentials,
    request: Request,
    response: Response,
    db: Db,
    settings: SettingsDep,
) -> User:
    # Eén limiet per account, en een ruimere per bezoeker voor wie accounts afloopt.
    per_visitor: Throttle = request.app.state.login_attempts
    per_account: Throttle = request.app.state.failed_logins
    key = f"{_client(request)} {credentials.email}"
    if not (per_visitor.allow(_client(request)) and per_account.allow(key)):
        raise HTTPException(
            429, "Te veel pogingen. Probeer het over een kwartier opnieuw."
        )
    user = db.exec(select(User).where(col(User.email) == credentials.email)).first()
    password_hash = user.password_hash if user else None
    if not password_matches(credentials.password, password_hash) or not user:
        raise HTTPException(401, "Dit e-mailadres of wachtwoord klopt niet.")
    per_account.clear(key)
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
    response.delete_cookie(COOKIE)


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


def _change_photo(db: Session, photos: PhotoStore, user: User, new: str | None) -> User:
    # Eén tegelijk, anders ruimen twee nieuwe foto's allebei dezelfde oude op.
    with _changing_photo:
        db.refresh(user)
        old, user.photo_id = user.photo_id, new
        db.add(user)
        db.commit()
    if old:
        photos.remove(old)
    return user


@router.post("/me/photo", response_model=MePublic, dependencies=Uploads)
def set_photo(photo: UploadFile, user: MeDep, db: Db, photos: Photos) -> User:
    new = photos.save(photo.file, longest_side=PROFILE_PHOTO_SIDE)
    return _change_photo(db, photos, user, new)


@router.delete("/me/photo", response_model=MePublic)
def remove_photo(user: MeDep, db: Db, photos: Photos) -> User:
    return _change_photo(db, photos, user, None)
