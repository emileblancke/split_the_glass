# Split the Glass

A pub game for friends, played on the phone. Take one sip and try to land the beer exactly
on the line of the glass. A photo gives you a score, and each group has a leaderboard per
beer brand and in total.

## Folders

- `frontend/`: the app for the phone, in React and TypeScript with Vite. It measures the
  beer in the photo itself, without an outside service.
- `backend/`: the API, in Python with FastAPI and SQLModel.
- `PRODUCT.md` and `DESIGN.md`: what the app does and how it looks, in Dutch.

One container serves both the app and the API. The database is SQLite. The database and the
photos are kept in the Docker volume `data`.

## On your own computer

```bash
docker compose -f docker-compose.local.yml up --build
```

Then open http://localhost:8020.

To work on the code, start the API and the app separately:

```bash
cd backend && uv run alembic upgrade head && uv run uvicorn app.main:create_app --factory --reload
```

```bash
cd frontend && npm install && npm run dev
```

Then open http://localhost:5173. It starts with demo data and does not use the API. To use the
API, put `VITE_API_MOCK=false` in `frontend/.env.local`.

If uv looks for packages at a company index from your own settings, run
`export UV_NO_CONFIG=1` first.

Checks for the backend: `uv run pytest`, `uv run ty check` and `uv run ruff check`.
Checks for the frontend: `npm test`, `npx tsc --noEmit` and `npx biome check`.

After you change `backend/app/models.py`, make a migration with
`uv run alembic revision --autogenerate -m "what changed"`. It runs when the container starts.

## On the server

The app joins the Docker network `web` as `split-the-glass` and publishes no ports.

1. Put this repo on the server, and in its folder run:

   ```bash
   sudo docker compose up -d --build
   ```

2. In the Cloudflare dashboard, add a public hostname to the tunnel with type `HTTP` and URL
   `split-the-glass:8000`.
3. In the same dashboard, turn on "Always Use HTTPS" under SSL/TLS, Edge Certificates. The
   app also sends visitors to HTTPS itself, but this does it before they reach your server.

To update, also with the latest security fixes of Debian, Python and Node:

```bash
git pull && sudo docker compose build --pull && sudo docker compose up -d
```

`sudo docker compose down -v` erases all
accounts, scores and photos.

The camera only works over HTTPS, which the tunnel provides.

## Settings

All optional, in a file `.env` next to `docker-compose.yml`. See `.env.example`.

- `SESSION_DAYS`: how long someone stays logged in. Default 365.
- `MAX_PHOTO_MB`: the largest photo the server accepts. Default 2. The app itself sends less
  than 1 MB.
- `MAX_PHOTOS_PER_DAY`: how many photos one player can take in 24 hours. Default 100. All
  players on one internet connection together can take five times as many.
- `PHOTO_STORAGE_GB`: how much room all photos may take together. Default 10. When it is
  full, new photos are refused. Nothing is deleted.

## Disk space

Every photo is stored as a small WebP of at most 1280 pixels, about 60 to 140 KB each and
never more than 300 KB, plus a tiny one for lists. So 10 GB holds roughly 70,000 photos or
more. The container log is limited to 30 MB.

Each update leaves the previous Docker image behind, about 400 MB. This removes all unused
images without a name on the server, also those of other projects:

```bash
sudo docker image prune
```

## Backup

This writes everything to `split.tar.gz`, while the app keeps running:

```bash
sudo docker compose exec -T app sh -c 'rm -f /tmp/split.db && python -c "import sqlite3; sqlite3.connect(\"/data/split.db\").execute(\"VACUUM INTO \\\"/tmp/split.db\\\"\")" && tar -cz -C /tmp split.db -C /data photos' > split.tar.gz
```

To put it back, which replaces what is there now:

```bash
sudo docker compose stop
```

```bash
sudo docker compose run --rm -T app sh -c 'cd /data && rm -rf split.db* photos && tar -xz' < split.tar.gz
```

```bash
sudo docker compose up -d
```
