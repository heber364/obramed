-- Feature 2 (#12): receitas e despesas da obra.
-- Migração só aditiva. Nada aqui apaga ou muda dado que já existe.
--
-- Isolamento em três camadas:
-- 1. RLS ligado e forçado com a mesma regra das obras.
-- 2. Chave estrangeira composta (empresa_id, obra_id): o lançamento só aponta
--    para obra da MESMA empresa. Isso importa porque a checagem de chave
--    estrangeira do Postgres não passa pelo RLS da tabela referenciada.
-- 3. O adaptador filtra por empresa_id em toda consulta.
--
-- Excluir não apaga a linha: marca excluido_em e excluido_por, para ficar
-- registrado quem excluiu e quando. Por isso a aplicação não recebe DELETE.

alter table obras add constraint obras_empresa_id_unico unique (empresa_id, id);

create table lancamentos (
  id              uuid primary key default gen_random_uuid(),
  empresa_id      uuid not null default empresa_atual() references empresas (id) on delete cascade,
  obra_id         uuid not null,
  tipo            text not null check (tipo in ('despesa', 'receita')),
  categoria       text not null,
  -- Centavos, inteiro. O teto é o mesmo do teclado da tela: R$ 9.999.999,99.
  valor_centavos  bigint not null check (valor_centavos > 0 and valor_centavos <= 999999999),
  data            date not null,
  descricao       text check (descricao is null or length(descricao) between 1 and 120),
  criado_por      uuid default usuario_atual() references usuarios (id) on delete set null,
  -- clock_timestamp(), e não now(): dois lançamentos na mesma transação
  -- ficam com horas diferentes e a lista do dia sai sempre na mesma ordem.
  criado_em       timestamptz not null default clock_timestamp(),
  alterado_por    uuid references usuarios (id) on delete set null,
  alterado_em     timestamptz,
  excluido_por    uuid references usuarios (id) on delete set null,
  excluido_em     timestamptz,
  -- Sem "on delete cascade": apagar uma obra com lançamentos dá erro, em vez
  -- de levar o dinheiro junto. Obra se arquiva, não se apaga. Apagar a empresa
  -- inteira continua funcionando, porque a checagem é no fim do comando.
  constraint lancamentos_obra_da_empresa foreign key (empresa_id, obra_id)
    references obras (empresa_id, id),
  -- Categorias iniciais da #12. Categoria nova entra por migração nova.
  constraint lancamentos_categoria_do_tipo check (
    (tipo = 'despesa' and categoria in ('material', 'mao_de_obra', 'projeto_e_taxas', 'equipamento', 'outros'))
    or (tipo = 'receita' and categoria in ('parcela_caixa', 'recurso_proprio', 'outros'))
  )
);

-- Lista do mês e totais: sempre por obra e período, sem os excluídos.
create index lancamentos_obra_data on lancamentos (empresa_id, obra_id, data desc)
  where excluido_em is null;

alter table lancamentos enable row level security;
alter table lancamentos force row level security;
create policy lancamentos_isolamento on lancamentos
  using (empresa_id = empresa_atual())
  with check (empresa_id = empresa_atual());

-- Sem DELETE: excluir é marcar excluido_em.
grant select, insert, update on lancamentos to obramed_app;
