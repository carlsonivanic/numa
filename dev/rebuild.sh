#!/usr/bin/env bash
# Compile this checkout (also a git worktree, with uncommitted changes) and restart the dev app with the new classes.
# Run up.sh first. `docker compose -f compose.yml -f compose.live.yml up -d app` switches the app to live files.
# Fast: incremental, in its own copy, so it does not wait for a test run. A new dependency in pom.xml needs up.sh.
set -euo pipefail
cd "$(dirname "$0")/.."
ctx="$HOME/.cache/numa-dev-build"
mkdir -p "$ctx"
# The git plugin needs a real .git folder; a worktree has only a pointer file.
[ -d "$ctx/.git" ] || git clone -q --no-checkout "$(git rev-parse --path-format=absolute --git-common-dir)" "$ctx"
rsync -a --delete --exclude node_modules --exclude /main/frontend/node src/ "$ctx/src/"
rsync -a .mvn mvnw pom.xml lombok.config "$ctx/"
(cd "$ctx" && ./mvnw -q compile -Djacoco.skip=true -Dskip.npm=true -Dskip.installnodenpm=true 2>&1 | grep -v '^WARNING' || true; exit ${PIPESTATUS[0]})
export DEV_UID=$(id -u) DEV_GID=$(id -g)
cd dev
live="docker compose -f compose.yml -f compose.live.yml"
$live up -d --no-recreate app >/dev/null 2>&1
$live restart app >/dev/null 2>&1
# Ask the port: the container health check runs only every 30 seconds.
for _ in $(seq 120); do
    curl -fs -o /dev/null http://127.0.0.1:3180/actuator/health/liveness && echo "Numa dev is up" && exit
    sleep 0.5
done
echo "The app did not start. See: docker logs numa-dev-app-1" >&2; exit 1
