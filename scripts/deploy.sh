#!/usr/bin/env sh
# Production roll-out, run on the server from the repository checkout.
# Order: backup -> pull images -> migrate -> restart -> smoke test.
# Rollback is documented in docs/deployment.md.
set -eu

COMPOSE="docker compose -f compose.yml -f compose.prod.yml"
export COMPOSE
: "${APP_VERSION:?Set APP_VERSION (the release tag)}"
: "${DOMAIN:?Set DOMAIN}"
REGISTRY="${REGISTRY:-ghcr.io/oiibar}"
export APP_VERSION

echo "==> Pre-deploy database backup"
BACKUP_DIR="${BACKUP_DIR:-/srv/wisely/backups}" ./scripts/backup-db.sh

echo "==> Pulling $APP_VERSION images"
for image in wisely-api wisely-web; do
  docker pull "$REGISTRY/$image:$APP_VERSION"
  docker tag "$REGISTRY/$image:$APP_VERSION" "$image:$APP_VERSION"
done

echo "==> Running migrations"
$COMPOSE run --rm migrate

echo "==> Rolling out"
$COMPOSE up -d --no-build --wait api web caddy

echo "==> Smoke test"
./scripts/smoke-test.sh "https://$DOMAIN"

echo "$APP_VERSION" > .deployed-version
echo "Deployed $APP_VERSION"
