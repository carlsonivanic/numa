#!/usr/bin/env bash
# Drop the dev database and restore data/seed.dump.
set -euo pipefail
cd "$(dirname "$0")"
docker compose stop app
docker compose up -d --wait db
docker compose exec -T db psql -v ON_ERROR_STOP=1 -U accounting -d postgres \
    -c "drop database accountingdb with (force);" -c "create database accountingdb;"
exec ./up.sh
