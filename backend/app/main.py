from fastapi import APIRouter, FastAPI

from app.db import open_database
from app.errors import explain_in_dutch
from app.photos import PhotoStore
from app.routes import accounts, friends, groups, play, uploads
from app.security import Throttle
from app.settings import Settings
from app.site import SafeHeaders, serve_site

# Grote JSON kost tientallen keren zoveel geheugen als ze lang is.
TEXT_LIMIT = 64 * 1024
DAY = 24 * 60 * 60


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or Settings()
    app = FastAPI(
        title="Split the Glass",
        # De pagina met uitleg over de API laadt een script van een andere site. Dat
        # zou hier alles kunnen wat een ingelogde speler kan.
        openapi_url=None,
        max_body_size=TEXT_LIMIT,
    )
    app.state.settings = settings
    app.state.engine = open_database(settings.database)
    app.state.photos = PhotoStore(settings.photos, settings.photo_storage_gb)
    app.state.failed_logins = Throttle(limit=10, seconds=15 * 60)
    app.state.login_attempts = Throttle(limit=100, seconds=15 * 60)
    app.state.new_accounts = Throttle(limit=30, seconds=60 * 60)
    app.state.new_groups = Throttle(limit=20, seconds=DAY)
    per_day = settings.max_photos_per_day
    app.state.uploads = Throttle(per_day, seconds=DAY)
    # Anders maakt iemand gewoon telkens een nieuw account.
    app.state.uploads_per_visitor = Throttle(per_day * 5, seconds=DAY)
    explain_in_dutch(app)
    app.add_middleware(SafeHeaders)

    api = APIRouter(prefix="/api/v1")
    for routes in (accounts, friends, groups, play):
        api.include_router(routes.router)
    # Wat extra voor de andere velden van het formulier.
    photo_limit = settings.max_photo_mb * 1024 * 1024 + TEXT_LIMIT
    api.include_router(uploads.router, max_body_size=photo_limit)
    app.include_router(api)

    @app.get("/health", include_in_schema=False)
    def health() -> dict[str, str]:
        return {"status": "ok"}

    if settings.frontend_dir:
        serve_site(app, settings.frontend_dir)

    return app
