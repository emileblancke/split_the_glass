#!/bin/sh
# Writes the database and the photos to split-DATE.tar.gz. The app keeps running.
# The file holds email addresses and photos, so only its owner can read it.
set -eu
umask 077
cd "$(dirname "$0")/.."
file="split-$(date +%F-%H%M%S).tar.gz"
trap 'rm -f "$file.part"' EXIT

docker compose exec -T split-the-glass sh -c '
  set -e
  rm -rf /data/backup
  mkdir /data/backup
  python -c "import sqlite3; sqlite3.connect(\"/data/split.db\").execute(\"VACUUM INTO ?\", [\"/data/backup/split.db\"])"
  tar -cz -C /data/backup split.db -C /data photos
  rm -r /data/backup
' > "$file.part"

# Only a complete backup gets its real name.
tar -tzf "$file.part" split.db photos > /dev/null
mv "$file.part" "$file"
ls -l "$file"
