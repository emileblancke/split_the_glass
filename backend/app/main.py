from fastapi import APIRouter, FastAPI

from app.db import open_database
from app.errors import explain_in_dutch
from app.limits import MaxUpload
from app.photos import PhotoStore
from app.routes import accounts, friends, groups, play
from app.security import Throttle
from app.settings import Settings
from app.site import SafeHeaders, serve_site


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or Settings()
    app = FastAPI(
        title="Split the Glass",
        docs_url="/api/docs",
        redoc_url=None,
        openapi_url="/api/openapi.json",
    )
    app.state.settings = settings
    app.state.engine = open_database(settings.database)
    app.state.photos = PhotoStore(settings.photos, settings.photo_storage_gb)
    app.state.failed_logins = Throttle(limit=10, seconds=15 * 60)
    app.state.login_attempts = Throttle(limit=100, seconds=15 * 60)
    app.state.new_accounts = Throttle(limit=30, seconds=60 * 60)
    app.state.uploads = Throttle(settings.max_photos_per_day, seconds=24 * 60 * 60)
    explain_in_dutch(app)
    app.add_middleware(MaxUpload, megabytes=settings.max_photo_mb)
    app.add_middleware(SafeHeaders)

    api = APIRouter(prefix="/api/v1")
    for routes in (accounts, friends, groups, play):
        api.include_router(routes.router)
    app.include_router(api)

    @app.get("/health", include_in_schema=False)
    def health() -> dict[str, str]:
        return {"status": "ok"}

    if settings.frontend_dir:
        serve_site(app, settings.frontend_dir)

    return app
