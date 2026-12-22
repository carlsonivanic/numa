#!/usr/bin/env bash
# Dump the live database and documents to ~/backups/numa. Keeps the last 14.
set -euo pipefail
cd ~/apps/numa
OUT=~/backups/numa STAMP=$(date +%Y%m%d-%H%M%S)
mkdir -p "$OUT" && chmod 700 "$OUT" && umask 077
docker compose exec -T db pg_dump -U accounting -Fc accountingdb > "$OUT/numa-$STAMP.dump.part"
mv "$OUT/numa-$STAMP.dump.part" "$OUT/numa-$STAMP.dump"
tar -C ~/apps/numa -czf "$OUT/numa-$STAMP-documents.tgz" documents
ls -1t "$OUT"/numa-*.dump | tail -n +15 | xargs -r rm --
ls -1t "$OUT"/numa-*-documents.tgz | tail -n +15 | xargs -r rm --
