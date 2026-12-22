#!/usr/bin/env bash
# Redeploy every Numa live instance from this checkout: one image and one web build, then per instance
# backup, migration and app restart. Instances: numa (~/apps/numa) and kemasku (~/apps/numa-kemasku).
# First set up each .env (see README.md).
set -euo pipefail
cd "$(dirname "$0")/../.."
SITE=~/sites/numa
# instance folder in deploy/, live folder, public host
INSTANCES=("numa ~/apps/numa numa.kkvj.my.id" "kemasku ~/apps/numa-kemasku kemasku.kkvj.my.id")
[ -z "$(git status --porcelain -- src web deploy/numa deploy/kemasku)" ] || { echo "Commit first." >&2; exit 1; }
for i in "${INSTANCES[@]}"; do
  read -r _ live _ <<<"$i"; live=${live/#\~/$HOME}
  [ -f "$live/.env" ] || { echo "$live/.env is missing." >&2; exit 1; }
done

docker build -q -t numa:local .
(cd web && pnpm install --frozen-lockfile --silent && pnpm build)
for i in "${INSTANCES[@]}"; do
  read -r src live _ <<<"$i"; live=${live/#\~/$HOME}
  mkdir -p "$live"/{documents,logs}
  cp "deploy/$src/compose.yml" deploy/numa/backup.sh "$live/"
  (cd "$live" && docker compose up -d --wait db && ./backup.sh && docker compose run --rm bootstrap && docker compose up -d --wait app)
done
# Both hosts serve these files. Old hashed files stay, so an open tab still finds its code. index.html and sw.js go last.
mkdir -p "$SITE"
rsync -a --exclude index.html --exclude sw.js web/dist/ "$SITE/"
cp web/dist/index.html web/dist/sw.js "$SITE/"
for i in "${INSTANCES[@]}"; do
  read -r _ _ host <<<"$i"
  curl -fsS -o /dev/null -w "$host web %{http_code}\n" "https://$host/signin"
  curl -fsS -w "\n" "https://$host/api/numa/session"
done
