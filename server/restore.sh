#!/bin/sh
# Replaces everything in the app with a backup: ./server/restore.sh split-DATE.tar.gz
# A damaged backup changes nothing.
set -eu
[ -s "${1:-}" ] || { echo "Usage: $0 split-DATE.tar.gz" >&2; exit 1; }
exec < "$1"
cd "$(dirname "$0")/.."
docker compose stop split-the-glass
trap 'docker compose up -d split-the-glass < /dev/null' EXIT

docker compose run --rm -T split-the-glass sh -c '
  set -e
  cd /data
  rm -rf restore
  mkdir restore
  trap "rm -rf /data/restore" EXIT
  tar -xz -C restore
  test -d restore/photos
  python -c "import sqlite3, sys; sys.exit(sqlite3.connect(\"file:restore/split.db?mode=ro\", uri=True).execute(\"PRAGMA integrity_check\").fetchone()[0] != \"ok\")"
  rm -rf split.db* photos
  mv restore/split.db restore/photos .
'
echo "Restored."
