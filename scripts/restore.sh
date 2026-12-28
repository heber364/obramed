#!/usr/bin/env bash
# Restores a backup into a NEW, empty database. Never restore over the
# production database: restore next to it, check, and only then switch. See
# docs/backup-and-restore.md.
#
# Usage: RESTORE_DATABASE_URL=postgres://.../new_database scripts/restore.sh file.dump
set -euo pipefail

file="${1:?Pass the .dump file}"
: "${RESTORE_DATABASE_URL:?Set RESTORE_DATABASE_URL (new, empty database)}"

if [[ -n "${PRODUCTION_DATABASE_URL:-}" && "$RESTORE_DATABASE_URL" == "$PRODUCTION_DATABASE_URL" ]]; then
  echo "Refused: the target is the production database." >&2
  exit 1
fi

if [[ -f "$file.sha256" ]]; then
  sha256sum --check --quiet "$file.sha256"
fi

# The target database must be empty (no tables).
tables=$(psql "$RESTORE_DATABASE_URL" -Atc "select count(*) from pg_tables where schemaname = 'public'")
if [[ "$tables" != "0" ]]; then
  echo "Refused: the target database already has $tables tables. Use a new database." >&2
  exit 1
fi

pg_restore --no-owner --exit-on-error --dbname="$RESTORE_DATABASE_URL" "$file"
# --no-owner leaves the link functions owned by whoever restored. They must
# go back to obramed_link, the role without BYPASSRLS (migration 0007).
psql "$RESTORE_DATABASE_URL" -v ON_ERROR_STOP=1 -q <<'SQL'
grant create on schema public to obramed_link;
alter function owner_link_project(bytea, date) owner to obramed_link;
alter function owner_link_photo(bytea, uuid) owner to obramed_link;
revoke create on schema public from obramed_link;
-- The plan functions go back to obramed_cobranca (migration 0010).
grant create on schema public to obramed_cobranca;
alter function create_company_subscription() owner to obramed_cobranca;
alter function check_active_project_limit() owner to obramed_cobranca;
-- And the Pro billing ones (migration 0011; renamed in 0018, and iniciar_checkout_do_pro was dropped).
alter function require_company_owner() owner to obramed_cobranca;
alter function cancel_pro() owner to obramed_cobranca;
alter function apply_billing_event(text, text, text, text, text, text, jsonb) owner to obramed_cobranca;
-- Pro trial without card (migration 0014).
alter function start_pro_trial() owner to obramed_cobranca;
-- Pix subscription link (migrations 0015 and 0016).
alter function link_pix_subscription(text, text, text, text) owner to obramed_cobranca;
-- Checkout start without the old trial flag (migration 0017).
alter function start_pro_checkout(text, text) owner to obramed_cobranca;
revoke create on schema public from obramed_cobranca;
SQL
echo "restored into a new database; check it before pointing the app at it"
