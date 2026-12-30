"""Alles waar een foto bij hoort. De limieten gelden vanzelf voor elke route hier."""

from threading import Lock
from typing import Annotated

from fastapi import APIRouter, Depends, Form, HTTPException, UploadFile
from sqlalchemy.exc import IntegrityError
from sqlmodel import Session, col, select

from app.deps import Db, GroupDep, MeDep, Photos, PhotoSlot, limit_uploads
from app.game import score_for
from app.models import Glass, Split, User
from app.photos import PROFILE_SIDES, PhotoStore
from app.routes.groups import get_glass, show_glass
from app.routes.play import show_split
from app.schemas import GlassPublic, MePublic, NewGlass, NewSplit, SplitPublic

router = APIRouter(dependencies=[PhotoSlot, Depends(limit_uploads)], tags=["foto's"])

_changing_photo = Lock()


def _keep(
    db: Session, photos: PhotoStore, item: Glass | Split | User, new: str | None
) -> None:
    """Lukt opslaan niet, dan blijft er ook geen losse foto achter."""
    db.add(item)
    try:
        db.commit()
    except Exception as error:
        if new:
            photos.remove(new)
        if isinstance(error, IntegrityError):
            raise HTTPException(409, "Dit is intussen gewist.") from None
        raise


def change_photo(db: Session, photos: PhotoStore, user: User, new: str | None) -> User:
    """Zet een nieuwe profielfoto, of geen, en ruimt de oude op."""
    # Eén tegelijk, anders ruimen twee nieuwe foto's allebei dezelfde oude op.
    with _changing_photo:
        db.refresh(user)
        old, user.photo_id = user.photo_id, new
        _keep(db, photos, user, new)
        if old:
            photos.remove(old)
    return user


@router.post("/groups/{group_id}/glasses", status_code=201)
def add_glass(
    form: Annotated[NewGlass, Form(media_type="multipart/form-data")],
    group: GroupDep,
    me: MeDep,
    db: Db,
    photos: Photos,
) -> GlassPublic:
    # Ook die van splits, want het glas zelf kan gewist zijn.
    brands = [
        brand
        for table in (Glass, Split)
        for brand in db.exec(
            select(col(table.brand))
            .where(col(table.group_id) == group.id)
            .order_by(col(table.id))
        )
    ]
    # Niet in de database vergelijken: SQLite kent geen hoofdletters met accenten.
    known = next((b for b in brands if b.lower() == form.brand.lower()), None)
    glass = Glass(
        group_id=group.id,
        brand=known or form.brand,
        line=form.line,
        top=form.top,
        bottom=form.bottom,
        photo_id=photos.save(form.photo.file),
        added_by=me.id,
    )
    _keep(db, photos, glass, glass.photo_id)
    return show_glass(glass)


@router.post("/groups/{group_id}/splits", status_code=201)
def add_split(
    form: Annotated[NewSplit, Form(media_type="multipart/form-data")],
    group: GroupDep,
    me: MeDep,
    db: Db,
    photos: Photos,
) -> SplitPublic:
    glass = get_glass(db, group, form.glass_id)
    split = Split(
        group_id=group.id,
        glass_id=glass.id,
        user_id=me.id,
        brand=glass.brand,
        line=glass.line,
        level=form.level,
        adjusted=form.adjusted,
        score=score_for(line=glass.line, level=form.level),
        top=form.top,
        bottom=form.bottom,
        photo_id=photos.save(form.photo.file),
    )
    _keep(db, photos, split, split.photo_id)
    return show_split(split)


@router.post("/auth/me/photo", response_model=MePublic)
def set_photo(photo: UploadFile, me: MeDep, db: Db, photos: Photos) -> User:
    return change_photo(db, photos, me, photos.save(photo.file, PROFILE_SIDES))
