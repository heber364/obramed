-- Issue 211: email confirmation with a 6-digit code.
-- Additive migration only (expand). Nothing here deletes or changes existing data.
--
-- usuarios.email_verified_at: null = email not confirmed yet. Existing accounts stay
-- null and confirm on the next login (with the flag EMAIL_VERIFICATION_REQUIRED on).
--
-- email_codes is global, like usuarios and sessoes: it has no empresa_id and holds no
-- company data. Only the hash of the code is stored (sha256 of the code plus the row
-- id), never the code.

alter table usuarios add column email_verified_at timestamptz null;

create table email_codes (
  id          uuid primary key,
  user_id     uuid not null references usuarios (id) on delete cascade,
  purpose     text not null check (purpose in ('confirm_email', 'reset_password')),
  code_hash   text not null,
  expires_at  timestamptz not null,
  attempts    int not null default 0,
  used_at     timestamptz null,
  created_at  timestamptz not null default now()
);
create index email_codes_user on email_codes (user_id, purpose, created_at desc);

grant select, insert, update, delete on email_codes to obramed_app;
