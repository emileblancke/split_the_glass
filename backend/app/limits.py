from fastapi import HTTPException
from starlette.datastructures import Headers
from starlette.types import ASGIApp, Message, Receive, Scope, Send

TEXT_LIMIT = 64 * 1024


class MaxUpload:
    """Breekt een te groot verzoek af terwijl het binnenkomt, ook zonder login."""

    def __init__(self, app: ASGIApp, megabytes: int) -> None:
        self.app = app
        # Wat extra voor de andere velden van het formulier.
        self.photo_limit = megabytes * 1024 * 1024 + TEXT_LIMIT

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        kind = Headers(scope=scope).get("content-type", "")
        if kind.startswith("multipart/form-data"):
            limit, message = self.photo_limit, "Deze foto is te groot. Kies een kleinere."
        else:
            # Grote JSON kost tientallen keren zoveel geheugen als ze lang is.
            limit, message = TEXT_LIMIT, "Dit bericht is te groot."
        seen = 0

        async def counted() -> Message:
            nonlocal seen
            part = await receive()
            seen += len(part.get("body", b""))
            if seen > limit:
                raise HTTPException(413, message)
            return part

        await self.app(scope, counted, send)
