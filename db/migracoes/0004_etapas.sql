-- Feature 6 (#16): avanço físico da obra em %.
-- Migração só aditiva. Nada aqui apaga ou muda dado que já existe.
--
-- O % da obra é a média dos percentuais das etapas, ponderada pelo peso. A
-- regra "a soma dos pesos é 100" é do domínio (testada em
-- tests/unit/regras-etapas.test.ts), porque a lista é salva inteira e a soma
-- só fecha no fim. O banco garante cada valor entre 0 e 100.
--
-- Isolamento nas mesmas três camadas de lançamentos: RLS ligado e forçado,
-- chave estrangeira composta com empresa_id (a checagem de chave estrangeira
-- não passa pelo RLS da tabela referenciada) e filtro por empresa_id no
-- adaptador.
--
-- Tirar uma etapa não apaga a linha: marca arquivada_em, e o histórico dela
-- continua guardado. O histórico só recebe inserção.

create table etapas (
  id                    uuid primary key default gen_random_uuid(),
  empresa_id            uuid not null default empresa_atual() references empresas (id) on delete cascade,
  obra_id               uuid not null,
  nome                  text not null check (length(nome) between 1 and 60),
  ordem                 integer not null check (ordem >= 0),
  peso                  smallint not null check (peso between 0 and 100),
  percentual_concluido  smallint not null default 0 check (percentual_concluido between 0 and 100),
  criado_por            uuid default usuario_atual() references usuarios (id) on delete set null,
  criado_em             timestamptz not null default clock_timestamp(),
  alterado_por          uuid references usuarios (id) on delete set null,
  alterado_em           timestamptz,
  arquivada_por         uuid references usuarios (id) on delete set null,
  arquivada_em          timestamptz,
  constraint etapas_obra_da_empresa foreign key (empresa_id, obra_id)
    references obras (empresa_id, id),
  constraint etapas_empresa_id_unico unique (empresa_id, id)
);

create index etapas_obra_ordem on etapas (empresa_id, obra_id, ordem)
  where arquivada_em is null;

alter table etapas enable row level security;
alter table etapas force row level security;
create policy etapas_isolamento on etapas
  using (empresa_id = empresa_atual())
  with check (empresa_id = empresa_atual());

-- Sem DELETE: tirar uma etapa é marcar arquivada_em.
grant select, insert, update on etapas to obramed_app;

create table etapas_historico (
  id          uuid primary key default gen_random_uuid(),
  empresa_id  uuid not null default empresa_atual() references empresas (id) on delete cascade,
  etapa_id    uuid not null,
  de          smallint not null check (de between 0 and 100),
  para        smallint not null check (para between 0 and 100),
  criado_por  uuid default usuario_atual() references usuarios (id) on delete set null,
  criado_em   timestamptz not null default clock_timestamp(),
  constraint etapas_historico_muda check (de <> para),
  constraint etapas_historico_etapa_da_empresa foreign key (empresa_id, etapa_id)
    references etapas (empresa_id, id)
);

create index etapas_historico_etapa on etapas_historico (empresa_id, etapa_id, criado_em desc);

alter table etapas_historico enable row level security;
alter table etapas_historico force row level security;
create policy etapas_historico_isolamento on etapas_historico
  using (empresa_id = empresa_atual())
  with check (empresa_id = empresa_atual());

-- Só leitura e inserção: o passado não se edita.
grant select, insert on etapas_historico to obramed_app;
