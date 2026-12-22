#!/usr/bin/env bash
# Redeploy Numa live from this checkout: image, migration, web files. First set up ~/apps/numa/.env (see README.md).
set -euo pipefail
cd "$(dirname "$0")/../.."
LIVE=~/apps/numa SITE=~/sites/numa
[ -z "$(git status --porcelain -- src web deploy/numa)" ] || { echo "Commit first." >&2; exit 1; }
[ -f "$LIVE/.env" ] || { echo "$LIVE/.env is missing." >&2; exit 1; }

docker build -q -t numa:local .
(cd web && pnpm install --frozen-lockfile --silent && pnpm build)
mkdir -p "$LIVE"/{documents,logs} "$SITE"
cp deploy/numa/{compose.yml,backup.sh} "$LIVE/"
cd "$LIVE"
docker compose up -d --wait db
./backup.sh
docker compose run --rm bootstrap
docker compose up -d --wait app
# Old hashed files stay, so an open tab still finds its code. index.html and sw.js go last.
rsync -a --exclude index.html --exclude sw.js ~-/web/dist/ "$SITE/"
cp ~-/web/dist/index.html ~-/web/dist/sw.js "$SITE/"
curl -fsS -o /dev/null -w "web %{http_code}\n" https://numa.kkvj.my.id/signin
curl -fsS -w "\n" https://numa.kkvj.my.id/api/numa/session
