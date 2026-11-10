#!/usr/bin/env sh
# Logical backup of the Wisely database (custom format, compressed).
#
#   ./scripts/backup-db.sh                # -> backups/wisely-YYYYmmdd-HHMMSS.dump
#   BACKUP_DIR=/srv/backups ./scripts/backup-db.sh
#   RETENTION_DAYS=14 ./scripts/backup-db.sh   # also prunes older dumps
#
# Runs pg_dump inside the db container, so no local Postgres client is needed.
set -eu

COMPOSE="${COMPOSE:-docker compose}"
BACKUP_DIR="${BACKUP_DIR:-backups}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
DB_USER="${POSTGRES_USER:-wisely}"
DB_NAME="${POSTGRES_DB:-wisely}"

mkdir -p "$BACKUP_DIR"
stamp="$(date -u +%Y%m%d-%H%M%S)"
target="$BACKUP_DIR/wisely-$stamp.dump"

$COMPOSE exec -T db pg_dump -U "$DB_USER" -d "$DB_NAME" --format=custom --no-owner --no-privileges > "$target.partial"
mv "$target.partial" "$target"

# Sanity check: the archive must be readable and list the core tables.
$COMPOSE exec -T db pg_restore --list < "$target" | grep -q 'TABLE public transactions' \
  || { echo "Backup verification failed: $target" >&2; exit 1; }

find "$BACKUP_DIR" -name 'wisely-*.dump' -type f -mtime "+$RETENTION_DAYS" -delete 2>/dev/null || true

echo "Backup written: $target ($(wc -c < "$target") bytes)"
