"""Serveert de gebouwde app, zodat app en API op één adres zitten."""

from pathlib import Path

from fastapi import FastAPI, HTTPException
from starlette.datastructures import MutableHeaders
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.responses import Response
from starlette.staticfiles import StaticFiles
from starlette.types import ASGIApp, Message, Receive, Scope, Send


class Site(StaticFiles):
    async def get_response(self, path: str, scope: Scope) -> Response:
        if path.startswith("api/"):
            raise HTTPException(404, "Dit bestaat niet.")
        built = path.startswith("assets/")
        try:
            response = await super().get_response(path, scope)
        except StarletteHTTPException as error:
            if error.status_code != 404 or built:
                raise
            # /groepen en /vriend/… zijn schermen in de app, geen bestanden.
            response = await super().get_response("index.html", scope)
        # Bestanden in assets krijgen bij elke versie een nieuwe naam, de rest niet.
        # Zonder "private" laat Cloudflare browsers de rest vier uur bewaren.
        response.headers["cache-control"] = (
            "public, max-age=31536000, immutable" if built else "private, no-cache"
        )
        return response


class SafeHeaders:
    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        async def with_headers(message: Message) -> None:
            if message["type"] == "http.response.start":
                headers = MutableHeaders(scope=message)
                headers["x-content-type-options"] = "nosniff"
                headers["referrer-policy"] = "same-origin"
                headers["content-security-policy"] = "frame-ancestors 'none'"
                if scope["path"].startswith("/api/"):
                    headers.setdefault("cache-control", "no-store")
            await send(message)

        await self.app(scope, receive, with_headers)


def serve_site(app: FastAPI, folder: Path) -> None:
    app.mount("/", Site(directory=folder, html=True))
