#!/bin/sh
# Applies any pending database migrations, then starts the command given (the backend).
# Set RUN_MIGRATIONS=false to skip them, for example when they are run as a separate step.
set -e

if [ "${RUN_MIGRATIONS:-true}" != "false" ]; then
  echo "Applying pending database migrations"
  node /app/node_modules/typeorm/cli.js migration:run -d dist/database/data-source.js
fi

exec "$@"
