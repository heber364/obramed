#!/usr/bin/env bash
# Backup lógico do banco em formato custom do pg_dump (comprimido, permite
# restaurar tabelas específicas). Veja docs/backup-e-restauracao.md.
#
# Uso: BACKUP_DATABASE_URL=postgres://... scripts/backup.sh [pasta-destino]
set -euo pipefail

: "${BACKUP_DATABASE_URL:?Defina BACKUP_DATABASE_URL (login só de leitura, de preferência)}"
destino="${1:-backups}"
mkdir -p "$destino"
arquivo="$destino/obramed-$(date -u +%Y%m%dT%H%M%SZ).dump"

pg_dump --format=custom --no-owner --file="$arquivo" "$BACKUP_DATABASE_URL"

# A soma de verificação mostra, na restauração, que o arquivo não foi corrompido.
sha256sum "$arquivo" > "$arquivo.sha256"
echo "$arquivo"
