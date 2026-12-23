-- 0001: base multiempresa do OBRAMED
--
-- Ideia central: o isolamento entre empresas é garantido pelo BANCO, não só pelo
-- código. Toda tabela com dados de uma empresa tem a coluna empresa_id e uma
-- política de Row Level Security (RLS). A aplicação define, no começo de cada
-- transação, qual empresa está ativa (app.empresa_id). O Postgres então filtra
-- sozinho as linhas, mesmo que alguém esqueça um WHERE no código.
--
-- Papéis:
--   * O usuário que roda as migrações é o DONO das tabelas.
--   * obramed_app é o papel da aplicação. Ele NÃO é dono, NÃO é superusuário e
--     NÃO tem BYPASSRLS, então as políticas valem para ele.
--   * O login que a aplicação usa (DATABASE_URL) recebe o papel obramed_app
--     com GRANT obramed_app TO <login>. Veja scripts/migrate.ts.

create extension if not exists pgcrypto; -- gen_random_uuid() e digest()

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'obramed_app') then
    create role obramed_app nologin nosuperuser nocreatedb nocreaterole nobypassrls;
  end if;
end
$$;

-- Contexto da requisição -------------------------------------------------------
-- current_setting(..., true) devolve NULL (ou '') quando a variável não foi
-- definida. Sem empresa definida, as funções devolvem NULL e nenhuma linha passa
-- pela política: o padrão é negar.

create or replace function empresa_atual() returns uuid
  language sql stable
  as $$ select nullif(current_setting('app.empresa_id', true), '')::uuid $$;

create or replace function usuario_atual() returns uuid
  language sql stable
  as $$ select nullif(current_setting('app.usuario_id', true), '')::uuid $$;

-- Tabelas globais (não pertencem a uma empresa) -------------------------------

create table usuarios (
  id          uuid primary key default gen_random_uuid(),
  email       text not null,
  nome        text not null,
  senha_hash  text not null,
  criado_em   timestamptz not null default now(),
  constraint usuarios_email_minusculo check (email = lower(email))
);
create unique index usuarios_email_unico on usuarios (email);

-- Sessão: guardamos só o SHA-256 do token. Se o banco vazar, os tokens dos
-- cookies continuam secretos.
create table sessoes (
  id_hash     text primary key,
  usuario_id  uuid not null references usuarios (id) on delete cascade,
  empresa_id  uuid not null,
  expira_em   timestamptz not null,
  criado_em   timestamptz not null default now()
);
create index sessoes_usuario on sessoes (usuario_id);

-- Limite de tentativas de login (contra força bruta). A chave é o e-mail ou o IP.
create table tentativas_login (
  id         bigint generated always as identity primary key,
  chave      text not null,
  criado_em  timestamptz not null default now()
);
create index tentativas_login_chave_data on tentativas_login (chave, criado_em);

-- Tabelas da empresa (isoladas por RLS) ---------------------------------------

create table empresas (
  id         uuid primary key default gen_random_uuid(),
  nome       text not null,
  criado_em  timestamptz not null default now()
);

create table membros (
  empresa_id  uuid not null references empresas (id) on delete cascade,
  usuario_id  uuid not null references usuarios (id) on delete cascade,
  papel       text not null check (papel in ('dono', 'admin', 'membro')),
  criado_em   timestamptz not null default now(),
  primary key (empresa_id, usuario_id)
);
create index membros_usuario on membros (usuario_id);

alter table sessoes
  add constraint sessoes_membro_fk foreign key (empresa_id, usuario_id)
  references membros (empresa_id, usuario_id) on delete cascade;

-- Tabela de exemplo para provar o isolamento. As features de verdade (receitas,
-- despesas, diário) seguem este mesmo modelo.
create table obras (
  id          uuid primary key default gen_random_uuid(),
  empresa_id  uuid not null default empresa_atual() references empresas (id) on delete cascade,
  nome        text not null check (length(nome) between 1 and 200),
  criado_em   timestamptz not null default now()
);
create index obras_empresa on obras (empresa_id);

-- Políticas --------------------------------------------------------------------
-- ENABLE liga o RLS; FORCE faz valer até para o dono da tabela. Sem FORCE, um
-- script rodando como dono enxergaria tudo.

alter table empresas enable row level security;
alter table empresas force row level security;
create policy empresas_isolamento on empresas
  using (id = empresa_atual())
  with check (id = empresa_atual());

alter table membros enable row level security;
alter table membros force row level security;
-- O usuário logado enxerga as próprias filiações (para escolher a empresa no
-- login), mas só altera membros da empresa ativa.
create policy membros_leitura on membros for select
  using (empresa_id = empresa_atual() or usuario_id = usuario_atual());
create policy membros_escrita on membros for insert
  with check (empresa_id = empresa_atual());
create policy membros_alteracao on membros for update
  using (empresa_id = empresa_atual())
  with check (empresa_id = empresa_atual());
create policy membros_remocao on membros for delete
  using (empresa_id = empresa_atual());

alter table obras enable row level security;
alter table obras force row level security;
create policy obras_isolamento on obras
  using (empresa_id = empresa_atual())
  with check (empresa_id = empresa_atual());

-- Permissões do papel da aplicação ---------------------------------------------
-- Só o necessário: nada de DDL, nada de TRUNCATE, nada de tabela de migração.

revoke all on all tables in schema public from public;
grant usage on schema public to obramed_app;
grant select, insert, update, delete on usuarios, sessoes, empresas, membros, obras to obramed_app;
grant select, insert, delete on tentativas_login to obramed_app;
grant usage on all sequences in schema public to obramed_app;
grant execute on function empresa_atual(), usuario_atual() to obramed_app;
