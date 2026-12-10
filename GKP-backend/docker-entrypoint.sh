#!/bin/sh
set -eu

if [ "${RUN_DB_INIT:-true}" = "true" ]; then
  node database/init.js
fi

if [ "${RUN_DB_SEED:-true}" = "true" ] && [ -n "${ADMIN_USERNAME:-}" ] && [ -n "${ADMIN_PASSWORD:-}" ]; then
  node database/seedAdmin.js
fi

exec node src/server.js
