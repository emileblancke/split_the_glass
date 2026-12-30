# The app for the phone.
FROM node:26-slim AS web
WORKDIR /src
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --ignore-scripts --no-fund --no-audit
COPY frontend ./
RUN npm run build

# The API, which also serves the app.
FROM python:3.14-slim

COPY --from=ghcr.io/astral-sh/uv:0.9 /uv /bin/uv

WORKDIR /srv
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy UV_PYTHON_DOWNLOADS=never \
    PYTHONUNBUFFERED=1 PATH="/srv/.venv/bin:$PATH" \
    DATA_DIR=/data FRONTEND_DIR=/srv/web

COPY backend/pyproject.toml backend/uv.lock ./
RUN uv sync --frozen --no-dev --no-cache

COPY backend/alembic.ini ./
COPY backend/migrations ./migrations
COPY backend/app ./app
COPY --from=web /src/dist ./web

RUN useradd --system app && mkdir /data && chown app /data
USER app
VOLUME /data

EXPOSE 8000

# The tunnel ends HTTPS and passes the scheme on, which decides whether the cookie is
# marked secure. Only the tunnel can reach this container, so its headers are trusted.
# One worker on purpose: the count of failed logins lives in its memory.
CMD ["sh", "-c", "alembic upgrade head && exec uvicorn app.main:create_app --factory --host 0.0.0.0 --port 8000 --proxy-headers --forwarded-allow-ips='*'"]
