"""Wat er over de lijn gaat. Dit is dezelfde vorm als frontend/src/api/types.ts."""

from datetime import datetime
from typing import Annotated, Self

from pydantic import (
    AfterValidator,
    BaseModel,
    ConfigDict,
    EmailStr,
    Field,
    StringConstraints,
    model_validator,
    validate_email,
)

Name = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=40)
]
Id = Annotated[str, StringConstraints(max_length=36)]
Fraction = Annotated[float, Field(ge=0, le=1)]
Email = Annotated[EmailStr, AfterValidator(str.lower)]


class UserPublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    code: str
    photo_url: str | None


class MePublic(UserPublic):
    email: str


def _as_registered(typed: str) -> str:
    """Schrijft het adres zoals bij het registreren, of laat het staan als het fout is."""
    try:
        return validate_email(typed)[1].lower()
    except ValueError:
        return typed


class NewAccount(BaseModel):
    name: Name
    email: Email
    password: Annotated[str, StringConstraints(min_length=8, max_length=128)]


class Credentials(BaseModel):
    # Geen controle op de vorm: elk fout adres krijgt hetzelfde antwoord.
    email: Annotated[
        str,
        StringConstraints(strip_whitespace=True, to_lower=True, max_length=320),
        AfterValidator(_as_registered),
    ]
    password: Annotated[str, StringConstraints(max_length=128)]


class FriendCode(BaseModel):
    code: Annotated[str, StringConstraints(max_length=300)]


class NewMembers(BaseModel):
    member_ids: Annotated[list[Id], Field(max_length=200)]


class NewGroup(NewMembers):
    name: Name


class Edges(BaseModel):
    """Rand en bodem van het glas op de foto, als fractie van de fotohoogte."""

    top: Fraction
    bottom: Fraction


class PhotoForm(Edges):
    @model_validator(mode="after")
    def rim_above_base(self) -> Self:
        if self.top >= self.bottom:
            raise ValueError("de rand moet boven de bodem staan")
        return self


class GlassForm(PhotoForm):
    brand: Name
    line: Fraction


class SplitForm(PhotoForm):
    glass_id: Id
    level: Fraction
    adjusted: bool


class GlassPublic(Edges):
    id: str
    brand: str
    line: float
    photo_url: str
    added_by: str
    created_at: datetime


class GroupPublic(BaseModel):
    id: str
    name: str
    owner_id: str
    members: list[UserPublic]
    glasses: list[GlassPublic]


class GroupSummary(BaseModel):
    id: str
    name: str
    members: list[UserPublic]
    brands: list[str]
    my_brands_played: list[str]
    my_rank: int | None


class SplitPublic(Edges):
    id: str
    group_id: str
    glass_id: str
    user_id: str
    brand: str
    line: float
    level: float
    adjusted: bool
    score: float
    photo_url: str
    created_at: datetime


class BestSplit(SplitPublic):
    group_name: str


class Entry(BaseModel):
    user_id: str
    score: float
    rank: int


class TotalEntry(Entry):
    brands_played: int


class BrandBoard(BaseModel):
    brand: str
    entries: list[Entry]


class Leaderboard(BaseModel):
    brands: list[BrandBoard]
    total: list[TotalEntry]
