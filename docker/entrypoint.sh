#!/bin/sh
set -e

case "$1" in
  web)
    node scripts/migrate.mjs
    exec node_modules/.bin/next start
    ;;
  worker)
    exec node dist/worker.mjs
    ;;
  migrate)
    exec node scripts/migrate.mjs
    ;;
  seed)
    node scripts/migrate.mjs
    exec node dist/seed.mjs
    ;;
  *)
    exec "$@"
    ;;
esac
