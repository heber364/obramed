#!/usr/bin/env bash
# Restaura um backup num banco NOVO e vazio. Nunca restaure por cima do banco
# de produção: restaure ao lado, confira e só então troque. Veja
# docs/backup-e-restauracao.md.
#
# Uso: RESTORE_DATABASE_URL=postgres://.../banco_novo scripts/restaurar.sh arquivo.dump
set -euo pipefail

arquivo="${1:?Informe o arquivo .dump}"
: "${RESTORE_DATABASE_URL:?Defina RESTORE_DATABASE_URL (banco novo e vazio)}"

if [[ -n "${PRODUCAO_DATABASE_URL:-}" && "$RESTORE_DATABASE_URL" == "$PRODUCAO_DATABASE_URL" ]]; then
  echo "Recusado: o destino é o banco de produção." >&2
  exit 1
fi

if [[ -f "$arquivo.sha256" ]]; then
  sha256sum --check --quiet "$arquivo.sha256"
fi

# O banco de destino precisa estar vazio (sem tabelas).
tabelas=$(psql "$RESTORE_DATABASE_URL" -Atc "select count(*) from pg_tables where schemaname = 'public'")
if [[ "$tabelas" != "0" ]]; then
  echo "Recusado: o banco de destino já tem $tabelas tabelas. Use um banco novo." >&2
  exit 1
fi

pg_restore --no-owner --exit-on-error --dbname="$RESTORE_DATABASE_URL" "$arquivo"
echo "restaurado em banco novo; confira antes de apontar a aplicação para ele"
