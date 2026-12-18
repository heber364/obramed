-- Issue #105: despesa ligada a uma etapa da obra (recurso do Pro).
-- Migração só aditiva (expandir): o código que está no ar continua funcionando,
-- porque a coluna nova é opcional e nenhum lançamento existente muda.
--
-- Lançamento antigo fica com etapa_id null, que a tela mostra como "Sem etapa".
-- Só despesa pode ter etapa: receita com etapa é recusada pelo banco.
--
-- Isolamento: a checagem de chave estrangeira do Postgres não passa pelo RLS da
-- tabela referenciada. Com uma chave só em etapa_id, uma despesa da empresa A
-- poderia apontar para uma etapa da empresa B, ou de outra obra da mesma
-- empresa. Por isso a chave é composta (empresa_id, obra_id, etapa_id): a etapa
-- tem de ser da mesma empresa e da mesma obra da despesa. Com etapa_id null a
-- chave não é conferida (MATCH SIMPLE), que é o "Sem etapa".
--
-- Sem política nova: lancamentos_isolamento já cobre a coluna. Etapa não se
-- apaga, se arquiva (a app não tem DELETE em etapas), então nenhuma despesa
-- perde a etapa e nenhum dinheiro some do relatório. Quem decide que só o Pro
-- grava etapa é a regra do plano no servidor (próximo PR); a volta ao Grátis
-- mantém os vínculos já gravados.

-- Alvo da chave estrangeira composta.
alter table etapas
  add constraint etapas_obra_e_empresa_unico unique (empresa_id, obra_id, id);

alter table lancamentos add column etapa_id uuid;

alter table lancamentos
  add constraint lancamentos_etapa_so_em_despesa
    check (etapa_id is null or tipo = 'despesa'),
  add constraint lancamentos_etapa_da_obra foreign key (empresa_id, obra_id, etapa_id)
    references etapas (empresa_id, obra_id, id);

-- Relatório por etapa: soma das despesas de uma obra, sem as excluídas.
create index lancamentos_obra_etapa on lancamentos (empresa_id, obra_id, etapa_id)
  where excluido_em is null;
