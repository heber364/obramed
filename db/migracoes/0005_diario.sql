-- Feature 4 (#14): diário de obra.
-- Migração só aditiva. Nada aqui apaga ou muda dado que já existe.
--
-- Um registro por obra por dia, garantido pela restrição única
-- diario_um_por_dia (o adaptador grava com "on conflict do nothing" e responde
-- "dia já registrado" em vez de derrubar a transação).
--
-- Isolamento nas mesmas três camadas de lançamentos e etapas: RLS ligado e
-- forçado, chave estrangeira composta com empresa_id (a checagem de chave
-- estrangeira não passa pelo RLS da tabela referenciada) e filtro por
-- empresa_id no adaptador.
--
-- As fotos do dia entram com a feature de fotos (#13), numa tabela de ligação
-- com chave composta (empresa_id, registro_id) e (empresa_id, arquivo_id).
-- Por isso esta tabela já tem a restrição única (empresa_id, id).

create table diario_registros (
  id            uuid primary key default gen_random_uuid(),
  empresa_id    uuid not null default empresa_atual() references empresas (id) on delete cascade,
  obra_id       uuid not null,
  data          date not null,
  clima         text not null check (clima in ('sol', 'nublado', 'chuva', 'chuva_forte')),
  equipe        smallint not null default 0 check (equipe between 0 and 999),
  servicos      text not null check (length(servicos) <= 500 and btrim(servicos) <> ''),
  criado_por    uuid default usuario_atual() references usuarios (id) on delete set null,
  criado_em     timestamptz not null default clock_timestamp(),
  alterado_por  uuid references usuarios (id) on delete set null,
  alterado_em   timestamptz,
  constraint diario_obra_da_empresa foreign key (empresa_id, obra_id)
    references obras (empresa_id, id),
  -- Também serve à linha do tempo (obra, do dia mais novo para o mais antigo).
  constraint diario_um_por_dia unique (empresa_id, obra_id, data),
  constraint diario_registros_empresa_id_unico unique (empresa_id, id)
);

alter table diario_registros enable row level security;
alter table diario_registros force row level security;
create policy diario_registros_isolamento on diario_registros
  using (empresa_id = empresa_atual())
  with check (empresa_id = empresa_atual());

-- Sem DELETE: apagar um dia do diário não está no escopo, e o registro é
-- histórico da obra.
grant select, insert, update on diario_registros to obramed_app;
