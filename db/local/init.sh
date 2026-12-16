#!/usr/bin/env bash
# Roda uma vez, quando o volume do Postgres local é criado.
# Cria o login da aplicação e o banco de testes. As permissões vêm das migrações.
set -euo pipefail
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
  -v senha="$POSTGRES_APP_PASSWORD" <<'SQL'
create role obramed_app_user login password :'senha';
create database obramed_teste;
SQL
