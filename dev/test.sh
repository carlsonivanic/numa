#!/usr/bin/env bash
# Run chosen test classes from a git worktree, two at a time: dev/test.sh TaxProfileTest,EvidenceFunctionalTest
# One run at a time per machine (flock). The full suite still uses run-tests.sh.
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p target/classes logs
# The git plugin cannot read a worktree, so write its file here.
cat > target/classes/git.properties <<P
git.branch=$(git rev-parse --abbrev-ref HEAD)
git.commit.id.abbrev=$(git rev-parse --short HEAD)
git.commit.id.full=$(git rev-parse HEAD)
git.commit.id=$(git rev-parse HEAD)
git.build.time=$(date -Iseconds)
git.commit.time=$(git log -1 --format=%cI)
git.commit.message.short=dev
git.build.version=dev
git.tags=
P
log="logs/test-$(date +%H%M%S).log"
flock /tmp/numa-mvn.lock ./mvnw -q test -Dmaven.gitcommitid.skip=true -Djacoco.skip=true -Dskip.npm=true -Dskip.installnodenpm=true -DforkCount="${FORKS:-2}" -DreuseForks=true -Dsurefire.failIfNoSpecifiedTests=false -Dtest="$1" > "$log" 2>&1 && echo "PASS $log" && exit
grep -E "^\[ERROR\]   |^\[ERROR\] Tests run|COMPILATION|\.java:" "$log" | cut -c1-260 | sort -u | head -40
echo "FAIL $log"; exit 1
