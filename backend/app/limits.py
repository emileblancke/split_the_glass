from fastapi import HTTPException
from starlette.types import ASGIApp, Message, Receive, Scope, Send


class MaxUpload:
    """Breekt een te groot verzoek af terwijl het binnenkomt, ook zonder login."""

    def __init__(self, app: ASGIApp, megabytes: int) -> None:
        self.app = app
        # Wat extra voor de andere velden van het formulier.
        self.limit = megabytes * 1024 * 1024 + 64 * 1024

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        seen = 0

        async def counted() -> Message:
            nonlocal seen
            message = await receive()
            seen += len(message.get("body", b""))
            if seen > self.limit:
                raise HTTPException(413, "Deze foto is te groot. Kies een kleinere.")
            return message

        await self.app(scope, counted, send)
