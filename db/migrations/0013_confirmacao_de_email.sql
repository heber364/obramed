-- Issue 211: confirmação de e-mail por código de 6 números.
-- Migração só aditiva (expand). Nada aqui apaga ou muda dado que já existe.
--
-- usuarios.email_verificado_em: null = e-mail ainda não confirmado. Contas que
-- já existem ficam com null e confirmam no próximo login (com a bandeira
-- EMAIL_VERIFICATION_REQUIRED ligada).
--
-- codigos_de_email é global, como usuarios e sessoes: não tem empresa_id e não
-- guarda dado de empresa. Guardamos só o hash do código (sha256 do código mais
-- o id da linha), nunca o código.

alter table usuarios add column email_verificado_em timestamptz null;

create table codigos_de_email (
  id           uuid primary key,
  usuario_id   uuid not null references usuarios (id) on delete cascade,
  finalidade   text not null check (finalidade in ('confirmar_email', 'redefinir_senha')),
  codigo_hash  text not null,
  expira_em    timestamptz not null,
  tentativas   int not null default 0,
  usado_em     timestamptz null,
  criado_em    timestamptz not null default now()
);
create index codigos_de_email_usuario on codigos_de_email (usuario_id, finalidade, criado_em desc);

grant select, insert, update, delete on codigos_de_email to obramed_app;
