#!/usr/bin/env bash
# Dump the live database and documents of the instance this copy sits in (~/apps/numa or ~/apps/numa-kemasku)
# to ~/backups/<instance>. Keeps the last 14.
set -euo pipefail
cd "$(dirname "$(readlink -f "$0")")"
NAME=$(basename "$PWD") OUT=~/backups/$(basename "$PWD") STAMP=$(date +%Y%m%d-%H%M%S)
mkdir -p "$OUT" && chmod 700 "$OUT" && umask 077
docker compose exec -T db pg_dump -U accounting -Fc accountingdb > "$OUT/$NAME-$STAMP.dump.part"
mv "$OUT/$NAME-$STAMP.dump.part" "$OUT/$NAME-$STAMP.dump"
tar -czf "$OUT/$NAME-$STAMP-documents.tgz" documents
ls -1t "$OUT"/"$NAME"-*.dump | tail -n +15 | xargs -r rm --
ls -1t "$OUT"/"$NAME"-*-documents.tgz | tail -n +15 | xargs -r rm --
