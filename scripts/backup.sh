#!/usr/bin/env bash
# Logical database backup in pg_dump custom format (compressed, allows restoring
# specific tables). See docs/backup-and-restore.md.
#
# Usage: BACKUP_DATABASE_URL=postgres://... scripts/backup.sh [target-folder]
set -euo pipefail

: "${BACKUP_DATABASE_URL:?Set BACKUP_DATABASE_URL (preferably a read-only login)}"
target="${1:-backups}"
mkdir -p "$target"
file="$target/obramed-$(date -u +%Y%m%dT%H%M%SZ).dump"

pg_dump --format=custom --no-owner --file="$file" "$BACKUP_DATABASE_URL"

# The checksum shows, at restore time, that the file was not corrupted.
sha256sum "$file" > "$file.sha256"
echo "$file"
