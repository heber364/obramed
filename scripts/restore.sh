#!/usr/bin/env bash
# Restaura um backup num banco NOVO e vazio. Nunca restaure por cima do banco
# de produção: restaure ao lado, confira e só então troque. Veja
# docs/backup-and-restore.md.
#
# Uso: RESTORE_DATABASE_URL=postgres://.../banco_novo scripts/restore.sh arquivo.dump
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
# --no-owner deixa as funções do link do dono com quem restaurou. Elas precisam
# voltar para obramed_link, o papel sem BYPASSRLS (migração 0007).
psql "$RESTORE_DATABASE_URL" -v ON_ERROR_STOP=1 -q <<'SQL'
grant create on schema public to obramed_link;
alter function obra_do_link(bytea, date) owner to obramed_link;
alter function foto_do_link(bytea, uuid) owner to obramed_link;
revoke create on schema public from obramed_link;
-- As funções do plano voltam para obramed_cobranca (migração 0010).
grant create on schema public to obramed_cobranca;
alter function criar_assinatura_da_empresa() owner to obramed_cobranca;
alter function conferir_limite_de_obras() owner to obramed_cobranca;
-- E as da cobrança do Pro (migração 0011).
alter function exigir_dono_da_empresa() owner to obramed_cobranca;
alter function iniciar_checkout_do_pro(text, text, boolean) owner to obramed_cobranca;
alter function cancelar_o_pro() owner to obramed_cobranca;
alter function aplicar_evento_de_cobranca(text, text, text, text, text, text, jsonb) owner to obramed_cobranca;
-- Pro trial without card (migration 0014).
alter function start_pro_trial() owner to obramed_cobranca;
-- Pix subscription link (migrations 0015 and 0016).
alter function link_pix_subscription(text, text, text, text) owner to obramed_cobranca;
-- Checkout start without the old trial flag (migration 0017).
alter function start_pro_checkout(text, text) owner to obramed_cobranca;
revoke create on schema public from obramed_cobranca;
SQL
echo "restaurado em banco novo; confira antes de apontar a aplicação para ele"
