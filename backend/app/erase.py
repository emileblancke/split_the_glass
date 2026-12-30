"""Wissen. Wat van jou is verdwijnt helemaal, wat van een ander is blijft staan.

Eerst de database, dan pas de foto's. Gaat er iets mis, dan is er nooit een split
waarvan de foto ontbreekt.
"""

from sqlalchemy import ColumnElement
from sqlmodel import Session, col, delete, or_, select, update

from app.models import Friendship, Glass, Group, LoginSession, Membership, Split, User
from app.photos import PhotoStore


def _finish(db: Session, photos: PhotoStore, gone: list[str]) -> None:
    db.commit()
    for photo_id in gone:
        photos.remove(photo_id)


def _splits(db: Session, which: ColumnElement[bool]) -> list[str]:
    gone = db.exec(delete(Split).where(which).returning(col(Split.photo_id)))
    return list(gone.scalars())


def _glasses(db: Session, which: ColumnElement[bool]) -> list[str]:
    # Een split heeft zijn eigen merk en lijn, dus die score blijft kloppen.
    glass_ids = select(Glass.id).where(which)
    db.exec(update(Split).where(col(Split.glass_id).in_(glass_ids)).values(glass_id=None))
    gone = db.exec(delete(Glass).where(which).returning(col(Glass.photo_id)))
    return list(gone.scalars())


def _groups_without_members(db: Session) -> list[str]:
    """Een groep zonder leden kan niemand nog openen, dus die ruimen we op."""
    empty = select(Group.id).where(col(Group.id).not_in(select(Membership.group_id)))
    gone = _splits(db, col(Split.group_id).in_(empty))
    gone += _glasses(db, col(Glass.group_id).in_(empty))
    db.exec(delete(Group).where(col(Group.id).in_(empty)))
    return gone


def erase_split(db: Session, photos: PhotoStore, split_id: str) -> None:
    _finish(db, photos, _splits(db, col(Split.id) == split_id))


def erase_glass(db: Session, photos: PhotoStore, glass_id: str) -> None:
    _finish(db, photos, _glasses(db, col(Glass.id) == glass_id))


def leave(db: Session, photos: PhotoStore, group_id: str, user_id: str) -> None:
    db.exec(
        delete(Membership).where(
            col(Membership.group_id) == group_id, col(Membership.user_id) == user_id
        )
    )
    _finish(db, photos, _groups_without_members(db))


def erase_account(db: Session, photos: PhotoStore, user_id: str) -> None:
    gone = _splits(db, col(Split.user_id) == user_id)
    gone += _glasses(db, col(Glass.added_by) == user_id)
    db.exec(
        delete(Friendship).where(
            or_(col(Friendship.user_id) == user_id, col(Friendship.friend_id) == user_id)
        )
    )
    db.exec(delete(LoginSession).where(col(LoginSession.user_id) == user_id))
    db.exec(delete(Membership).where(col(Membership.user_id) == user_id))
    db.exec(update(Group).where(col(Group.owner_id) == user_id).values(owner_id=None))
    gone += _groups_without_members(db)
    profile = db.exec(
        delete(User).where(col(User.id) == user_id).returning(col(User.photo_id))
    )
    gone += [photo_id for photo_id in profile.scalars() if photo_id]
    _finish(db, photos, gone)
