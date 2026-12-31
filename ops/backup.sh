#!/bin/sh
set -eu
umask 077
mkdir -p private/backups
file="private/backups/atlas-$(date -u +%Y%m%dT%H%M%SZ).dump"
docker compose -f ops/compose.yaml exec -T database pg_dump -Fc -U atlas atlas > "$file.part"
docker compose -f ops/compose.yaml exec -T database pg_restore --list < "$file.part" >/dev/null
mv "$file.part" "$file"
printf 'Checked archive catalog %s\n' "$file"
