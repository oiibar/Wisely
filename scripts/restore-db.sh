#!/usr/bin/env sh
# Restore a dump produced by backup-db.sh.
#
#   ./scripts/restore-db.sh backups/wisely-20261110-120000.dump            # into a scratch DB (safe)
#   ./scripts/restore-db.sh backups/wisely-20261110-120000.dump --replace  # overwrite the live DB
#
# Default mode restores into "<db>_restore_check" and prints row counts, which
# is how restores are rehearsed (see docs/disaster-recovery.md). --replace
# stops the API first so nothing writes during the restore.
set -eu

dump="${1:?Usage: restore-db.sh <dump-file> [--replace]}"
mode="${2:-check}"
COMPOSE="${COMPOSE:-docker compose}"
DB_USER="${POSTGRES_USER:-wisely}"
DB_NAME="${POSTGRES_DB:-wisely}"

[ -f "$dump" ] || { echo "No such file: $dump" >&2; exit 1; }

psql() { $COMPOSE exec -T db psql -v ON_ERROR_STOP=1 -U "$DB_USER" "$@"; }

if [ "$mode" = "--replace" ]; then
  target="$DB_NAME"
  echo "Stopping API and web to prevent writes during restore..."
  $COMPOSE stop api web
  psql -d postgres -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '$target' AND pid <> pg_backend_pid();" >/dev/null
  psql -d postgres -c "DROP DATABASE IF EXISTS \"$target\";"
else
  target="${DB_NAME}_restore_check"
  psql -d postgres -c "DROP DATABASE IF EXISTS \"$target\";"
fi

psql -d postgres -c "CREATE DATABASE \"$target\";"
$COMPOSE exec -T db pg_restore -U "$DB_USER" -d "$target" --no-owner --no-privileges --exit-on-error < "$dump"

echo "Restored into $target. Row counts:"
psql -d "$target" -c "SELECT (SELECT count(*) FROM users) AS users, (SELECT count(*) FROM categories) AS categories, (SELECT count(*) FROM transactions) AS transactions, (SELECT count(*) FROM budgets) AS budgets, (SELECT count(*) FROM migrations) AS migrations;"

if [ "$mode" = "--replace" ]; then
  $COMPOSE start api web
  echo "API and web restarted."
else
  psql -d postgres -c "DROP DATABASE \"$target\";" >/dev/null
  echo "Restore check passed; scratch database dropped."
fi
