#!/usr/bin/env bash
# Build numa:dev, start the dev database (when empty: restore data/seed.dump if it exists), migrate, start on 127.0.0.1:3180.
set -euo pipefail
cd "$(dirname "$0")"
export DEV_UID=$(id -u) DEV_GID=$(id -g)
mkdir -p data/pg data/documents data/logs
docker build -t numa:dev ..
docker compose up -d --wait db

psql() { docker compose exec -T db psql -v ON_ERROR_STOP=1 -U accounting -d accountingdb "$@"; }
if [ -f data/seed.dump ] && [ "$(psql -Atc "select count(*) from information_schema.tables where table_schema='public'")" = 0 ]; then
    docker compose exec -T db pg_restore -U accounting -d accountingdb --no-owner --exit-on-error < data/seed.dump
    # The copy must not talk to the outside world with the real credentials.
    psql -c "delete from device_tokens; delete from api_clients;"
fi

docker compose stop app
docker compose run --rm bootstrap
docker compose up -d --wait app
echo "Numa dev is up: http://127.0.0.1:3180"
