from typing import Annotated

from fastapi import APIRouter, Depends, Form, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse
from sqlmodel import Session, col, select

from app.deps import Db, GroupDep, MeDep, Photos, SettingsDep
from app.game import build_leaderboard, score_for
from app.models import Glass, Group, Membership, Split
from app.photos import PhotoStore
from app.routes.groups import photo_url, show_glass
from app.schemas import (
    BestSplit,
    GlassForm,
    GlassPublic,
    Leaderboard,
    SplitForm,
    SplitPublic,
)

router = APIRouter(tags=["spelen"])

BEST_SHOWN = 50


def _show(split: Split) -> SplitPublic:
    return SplitPublic(**split.model_dump(), photo_url=photo_url(split.photo_id))


def _keep(db: Session, photos: PhotoStore, item: Glass | Split) -> None:
    """Lukt opslaan niet, dan blijft er ook geen losse foto achter."""
    db.add(item)
    try:
        db.commit()
    except Exception:
        photos.remove(item.photo_id)
        raise


def limit_uploads(request: Request, me: MeDep, settings: SettingsDep) -> None:
    """Zo kan één speler de opslag niet in één keer vullen."""
    if not request.app.state.uploads.allow(me.id):
        raise HTTPException(
            429,
            f"Je hebt vandaag al {settings.max_photos_per_day} foto's genomen. "
            "Morgen kan je weer spelen.",
        )


Uploads = [Depends(limit_uploads)]


# FastAPI leest een formulier met velden én een bestand alleen als het bestand in
# hetzelfde model zit.
class NewGlass(GlassForm):
    photo: UploadFile


class NewSplit(SplitForm):
    photo: UploadFile


@router.post("/groups/{group_id}/glasses", status_code=201, dependencies=Uploads)
def add_glass(
    form: Annotated[NewGlass, Form(media_type="multipart/form-data")],
    group: GroupDep,
    me: MeDep,
    db: Db,
    photos: Photos,
) -> GlassPublic:
    brands = db.exec(
        select(Glass.brand)
        .where(col(Glass.group_id) == group.id)
        .order_by(col(Glass.created_at))
    )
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
    _keep(db, photos, glass)
    return show_glass(glass)


@router.get("/groups/{group_id}/splits")
def splits(group: GroupDep, db: Db) -> list[SplitPublic]:
    found = db.exec(
        select(Split)
        .where(col(Split.group_id) == group.id)
        .order_by(col(Split.created_at).desc())
    )
    return [_show(split) for split in found]


@router.post("/groups/{group_id}/splits", status_code=201, dependencies=Uploads)
def add_split(
    form: Annotated[NewSplit, Form(media_type="multipart/form-data")],
    group: GroupDep,
    me: MeDep,
    db: Db,
    photos: Photos,
) -> SplitPublic:
    glass = db.get(Glass, form.glass_id)
    if not glass or glass.group_id != group.id:
        raise HTTPException(404, "Dit glas bestaat niet in deze groep.")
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
    _keep(db, photos, split)
    return _show(split)


@router.get("/groups/{group_id}/leaderboard")
def leaderboard(group: GroupDep, db: Db) -> Leaderboard:
    return build_leaderboard(
        db.exec(select(Split).where(col(Split.group_id) == group.id))
    )


@router.get("/splits/best")
def best_splits(me: MeDep, db: Db) -> list[BestSplit]:
    """Je eigen beste splits, over alle groepen waar je nu in zit."""
    found = db.exec(
        select(Split, Group.name)
        .join(Group, col(Group.id) == col(Split.group_id))
        .join(Membership, col(Membership.group_id) == col(Group.id))
        .where(col(Split.user_id) == me.id, col(Membership.user_id) == me.id)
        .order_by(col(Split.score).desc(), col(Split.created_at))
        .limit(BEST_SHOWN)
    )
    return [
        BestSplit(**_show(split).model_dump(), group_name=name) for split, name in found
    ]


@router.get("/photos/{photo_id}", response_class=FileResponse)
def photo(photo_id: str, me: MeDep, db: Db, photos: Photos) -> FileResponse:
    for table in (Glass, Split):
        allowed = db.exec(
            select(table.id)
            .join(Membership, col(Membership.group_id) == col(table.group_id))
            .where(col(table.photo_id) == photo_id, col(Membership.user_id) == me.id)
        ).first()
        if allowed:
            return FileResponse(
                photos.path(photo_id),
                media_type="image/webp",
                # Een foto verandert nooit. Alleen de gsm zelf mag hem bewaren.
                headers={"cache-control": "private, max-age=31536000, immutable"},
            )
    raise HTTPException(404, "Deze foto bestaat niet.")
