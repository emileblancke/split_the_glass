"""Serveert de gebouwde app, zodat app en API op één adres zitten."""

from pathlib import Path

from fastapi import FastAPI, HTTPException
from starlette.datastructures import URL, Headers, MutableHeaders
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.responses import RedirectResponse, Response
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


# De app laadt alles van haar eigen adres. Mocht er ooit een vreemd script op een
# scherm belanden, dan weigert de browser het. Een foto die net genomen is, is een blob.
POLICY = "; ".join(
    [
        "default-src 'self'",
        "img-src 'self' blob:",
        # Vite zet een heel klein lettertype in de stijlen zelf.
        "font-src 'self' data:",
        "object-src 'none'",
        "base-uri 'none'",
        "form-action 'self'",
        "frame-ancestors 'none'",
    ]
)
# De camera en de bewegingssensoren zijn nodig voor het spel, de rest niet.
PERMISSIONS = (
    "camera=(self), accelerometer=(self), gyroscope=(self), microphone=(), geolocation=()"
)


class SafeHeaders:
    """Stuurt naar https en zet op elk antwoord wat de browser mag en bewaart."""

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        # De tunnel geeft door hoe de bezoeker binnenkwam. Zonder tunnel, zoals op je
        # eigen computer, staat dit er niet.
        if Headers(scope=scope).get("x-forwarded-proto") == "http":
            secure = URL(scope=scope).replace(scheme="https")
            await RedirectResponse(secure, 308)(scope, receive, send)
            return

        async def with_headers(message: Message) -> None:
            if message["type"] == "http.response.start":
                headers = MutableHeaders(scope=message)
                headers["x-content-type-options"] = "nosniff"
                headers["referrer-policy"] = "same-origin"
                headers["content-security-policy"] = POLICY
                headers["permissions-policy"] = PERMISSIONS
                if scope["scheme"] == "https":
                    headers["strict-transport-security"] = "max-age=31536000"
                if scope["path"].startswith("/api/"):
                    headers.setdefault("cache-control", "no-store")
            await send(message)

        await self.app(scope, receive, with_headers)


def serve_site(app: FastAPI, folder: Path) -> None:
    app.mount("/", Site(directory=folder, html=True))
