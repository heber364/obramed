#!/usr/bin/env bash
# Runs once, when the local Postgres volume is created.
# Creates the app login and the test database. The permissions come from the migrations.
set -euo pipefail
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
  -v senha="$POSTGRES_APP_PASSWORD" <<'SQL'
create role obramed_app_user login password :'senha';
create database obramed_teste;
SQL
