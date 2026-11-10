#!/bin/sh
# Single image, three explicit commands. Migrations are a separate step,
# never an implicit side effect of starting the API.
set -eu

case "${1:-serve}" in
  serve)
    exec node dist/main.js
    ;;
  migrate)
    exec node node_modules/typeorm/cli.js -d dist/database/data-source.js migration:run
    ;;
  migrate-revert)
    exec node node_modules/typeorm/cli.js -d dist/database/data-source.js migration:revert
    ;;
  seed)
    exec node dist/database/seed.js
    ;;
  *)
    exec "$@"
    ;;
esac
