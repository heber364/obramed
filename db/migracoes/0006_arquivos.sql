-- Feature 3 (#13): fotos da obra.
-- Migração só aditiva. Nada aqui apaga ou muda dado que já existe.
--
-- A tabela guarda só os dados da foto; os bytes ficam no armazenamento
-- (Vercel Blob privado em produção), atrás da porta ArmazenamentoDeArquivos.
-- A chave do objeto é só aleatória ("f/" + 32 bytes em base64url), sem
-- empresa_id: a ligação foto ↔ empresa fica aqui, onde o RLS protege.
--
-- Isolamento nas mesmas três camadas de lançamentos e etapas: RLS ligado e
-- forçado, chave estrangeira composta com empresa_id e filtro por empresa_id
-- no adaptador.
--
-- A aplicação só muda as colunas de exclusão (grant por coluna): nenhum erro
-- da app consegue trocar a chave, a obra ou o tipo de uma foto.
--
-- unique (empresa_id, obra_id, id) é para a ligação com o diário (#14)
-- garantir por chave estrangeira que a foto é da mesma obra e da mesma
-- empresa do registro.

create table arquivos (
  id                 uuid primary key default gen_random_uuid(),
  empresa_id         uuid not null default empresa_atual() references empresas (id) on delete cascade,
  obra_id            uuid not null,
  chave              text not null unique check (chave ~ '^f/[A-Za-z0-9_-]{43}$'),
  chave_miniatura    text not null unique check (chave_miniatura = chave || '-m'),
  tipo               text not null check (tipo in ('image/jpeg', 'image/png', 'image/webp')),
  tipo_miniatura     text not null check (tipo_miniatura in ('image/jpeg', 'image/png', 'image/webp')),
  -- Bytes. A Vercel recusa corpo acima de 4,5 MB; o envio aceita até 4 MiB.
  tamanho            integer not null check (tamanho between 1 and 4194304),
  tamanho_miniatura  integer not null check (tamanho_miniatura between 1 and 4194304),
  largura            smallint not null check (largura between 1 and 4096),
  altura             smallint not null check (altura between 1 and 4096),
  criado_por         uuid default usuario_atual() references usuarios (id) on delete set null,
  criado_em          timestamptz not null default clock_timestamp(),
  excluido_por       uuid references usuarios (id) on delete set null,
  excluido_em        timestamptz,
  constraint arquivos_obra_da_empresa foreign key (empresa_id, obra_id)
    references obras (empresa_id, id),
  constraint arquivos_empresa_id_unico unique (empresa_id, id),
  constraint arquivos_da_obra_unico unique (empresa_id, obra_id, id)
);

create index arquivos_obra on arquivos (empresa_id, obra_id, criado_em desc)
  where excluido_em is null;

alter table arquivos enable row level security;
alter table arquivos force row level security;
create policy arquivos_isolamento on arquivos
  using (empresa_id = empresa_atual())
  with check (empresa_id = empresa_atual());

-- Sem DELETE e sem UPDATE fora da exclusão.
grant select, insert on arquivos to obramed_app;
grant update (excluido_por, excluido_em) on arquivos to obramed_app;
