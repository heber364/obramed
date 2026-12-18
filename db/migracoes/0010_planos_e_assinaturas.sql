-- Planos Grátis e Pro (#75). Migração só aditiva: tabelas, funções e gatilhos
-- novos. Nada que já existe some ou muda de tipo.
--
-- O que muda para quem já usa o app:
--   * Toda empresa ganha uma linha em assinaturas, no plano free. Empresa nova
--     ganha a linha na mesma transação do cadastro (gatilho em empresas).
--   * O banco passa a recusar a 4ª obra ativa no free, também ao desarquivar.
--     O código de hoje já trava em 1 obra (Essencial), então ninguém esbarra
--     nisso antes do código novo.
--   * Quando o Pro acaba, nada é apagado: as obras ativas além da 3ª (pela
--     ordem de criação) ficam só para consulta. O banco recusa gravar nelas e
--     nos lançamentos, etapas, diário e fotos delas. Arquivar continua livre.
--
-- Quem muda o plano: a app (obramed_app) só LÊ assinaturas. Quem grava é o
-- papel obramed_cobranca, sem login e sem BYPASSRLS, dono das funções
-- security definer deste arquivo. A função do webhook do Asaas, que vai
-- mudar o plano, entra na migração da #79, com o mesmo dono.
--
-- Os números (3 obras, 3 dias de carência) espelham src/dominio/regras/planos.ts.
-- Um teste de integração confere que os dois lados dizem o mesmo.

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'obramed_cobranca') then
    create role obramed_cobranca nologin nosuperuser nocreatedb nocreaterole nobypassrls;
  end if;
end
$$;

-- Quem migra precisa poder assumir o papel para torná-lo dono das funções.
grant obramed_cobranca to current_user;

create type plano as enum ('free', 'pro');
create type situacao_assinatura as enum ('teste', 'ativa', 'atrasada', 'cancelada');

create table assinaturas (
  empresa_id             uuid primary key default empresa_atual() references empresas (id) on delete cascade,
  plano                  plano not null default 'free',
  situacao               situacao_assinatura,
  teste_ate              timestamptz,
  pago_ate               timestamptz,
  gateway                text check (gateway is null or length(gateway) between 1 and 40),
  gateway_cliente_id     text check (gateway_cliente_id is null or length(gateway_cliente_id) between 1 and 200),
  gateway_assinatura_id  text unique
    check (gateway_assinatura_id is null or length(gateway_assinatura_id) between 1 and 200),
  atualizado_em          timestamptz not null default now(),
  -- Teste sem data de fim não existe.
  constraint assinaturas_teste_com_fim check (situacao is distinct from 'teste' or teste_ate is not null)
);

alter table assinaturas enable row level security;
alter table assinaturas force row level security;
-- A app lê só a da própria empresa. Sem política de escrita para ela.
create policy assinaturas_leitura on assinaturas for select
  using (empresa_id = empresa_atual());
-- obramed_cobranca não tem login: só as funções deste arquivo (e a do webhook)
-- rodam como ele. Ele precisa achar a assinatura de qualquer empresa porque o
-- webhook chega sem sessão.
create policy assinaturas_cobranca on assinaturas to obramed_cobranca
  using (true)
  with check (true);

grant select on assinaturas to obramed_app;
grant select, insert, update on assinaturas to obramed_cobranca;

-- Eventos do gateway já processados, para não aplicar o mesmo duas vezes. Não
-- guarda o corpo do evento: ele traz nome e documento do cliente.
create table eventos_de_cobranca (
  gateway      text not null check (length(gateway) between 1 and 40),
  evento_id    text not null check (length(evento_id) between 1 and 200),
  empresa_id   uuid references empresas (id) on delete cascade,
  tipo         text not null check (length(tipo) between 1 and 100),
  recebido_em  timestamptz not null default now(),
  primary key (gateway, evento_id)
);

alter table eventos_de_cobranca enable row level security;
alter table eventos_de_cobranca force row level security;
-- A app não lê nem grava eventos: nenhuma política e nenhum grant para ela.
create policy eventos_de_cobranca_cobranca on eventos_de_cobranca to obramed_cobranca
  using (true)
  with check (true);
grant select, insert on eventos_de_cobranca to obramed_cobranca;

-- O que as funções de obramed_cobranca leem.
grant usage on schema public to obramed_cobranca;
grant execute on function empresa_atual(), usuario_atual() to obramed_cobranca;
grant select (id, empresa_id, criado_em, arquivada_em) on obras to obramed_cobranca;
grant select (id) on empresas to obramed_cobranca;

-- Empresas que já existem: todas começam no free.
insert into assinaturas (empresa_id)
select id from empresas
on conflict (empresa_id) do nothing;

-- plano_vigente / limite_de_obras ------------------------------------------------
-- Pro vale enquanto o teste não acabou ou enquanto pago_ate + 3 dias de
-- carência está no futuro. Sem linha (empresa de outra pessoa, com o RLS da
-- app): free. security invoker: a app só enxerga a própria assinatura.

create function plano_vigente(p_empresa uuid)
  returns plano
  language sql
  stable
  set search_path = pg_catalog, public, pg_temp
as $$
  select coalesce(
    (select 'pro'::public.plano
       from public.assinaturas a
      where a.empresa_id = p_empresa
        and a.plano = 'pro'
        and ((a.situacao = 'teste' and a.teste_ate > now())
          or (a.pago_ate is not null and a.pago_ate + interval '3 days' > now()))),
    'free'::public.plano)
$$;

-- Obras ativas que o plano permite. null = sem limite (Pro).
create function limite_de_obras(p_empresa uuid)
  returns integer
  language sql
  stable
  set search_path = pg_catalog, public, pg_temp
as $$
  select case public.plano_vigente(p_empresa) when 'pro' then null else 3 end
$$;

-- A obra está ativa, mas além do limite do plano (pela ordem de criação)?
-- Acontece só depois que o Pro acaba: a obra fica só para consulta.
create function obra_so_consulta(p_empresa uuid, p_obra uuid)
  returns boolean
  language sql
  stable
  set search_path = pg_catalog, public, pg_temp
as $$
  select coalesce(
    (select r.posicao > public.limite_de_obras(p_empresa)
       from (select o.id, row_number() over (order by o.criado_em, o.id) as posicao
               from public.obras o
              where o.empresa_id = p_empresa and o.arquivada_em is null) r
      where r.id = p_obra),
    false)
$$;

revoke all on function plano_vigente(uuid), limite_de_obras(uuid), obra_so_consulta(uuid, uuid) from public;
grant execute on function plano_vigente(uuid), limite_de_obras(uuid), obra_so_consulta(uuid, uuid)
  to obramed_app, obramed_cobranca;

-- Assinatura da empresa nova -----------------------------------------------------

create function criar_assinatura_da_empresa()
  returns trigger
  language plpgsql
  security definer
  set search_path = pg_catalog, public, pg_temp
as $$
begin
  insert into public.assinaturas (empresa_id) values (new.id)
  on conflict (empresa_id) do nothing;
  return new;
end
$$;

create trigger empresas_criar_assinatura
  after insert on empresas
  for each row execute function criar_assinatura_da_empresa();

-- Limite de obras ativas ---------------------------------------------------------
-- Antes de criar e antes de desarquivar: trava a linha da assinatura (dois
-- pedidos ao mesmo tempo esperam um pelo outro), conta as obras ativas e
-- recusa se passar do limite. Roda como obramed_cobranca porque a app não
-- pode travar (select ... for update pede update em assinaturas). A contagem
-- passa pelo RLS de obras com a empresa de quem chamou.

create function conferir_limite_de_obras()
  returns trigger
  language plpgsql
  security definer
  set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_limite integer;
  v_ativas integer;
begin
  if new.arquivada_em is not null then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.arquivada_em is null then
    return new;
  end if;

  insert into public.assinaturas (empresa_id) values (new.empresa_id)
  on conflict (empresa_id) do nothing;
  perform 1 from public.assinaturas a where a.empresa_id = new.empresa_id for update;

  v_limite := public.limite_de_obras(new.empresa_id);
  if v_limite is null then
    return new;
  end if;
  select count(*) into v_ativas
    from public.obras o
   where o.empresa_id = new.empresa_id and o.arquivada_em is null and o.id <> new.id;
  if v_ativas >= v_limite then
    raise exception 'limite de obras ativas do plano: %', v_limite
      using errcode = 'OB001';
  end if;
  return new;
end
$$;

create trigger obras_limite_ao_criar
  before insert on obras
  for each row execute function conferir_limite_de_obras();

create trigger obras_limite_ao_desarquivar
  before update of arquivada_em on obras
  for each row
  when (old.arquivada_em is not null and new.arquivada_em is null)
  execute function conferir_limite_de_obras();

-- Obra só para consulta ----------------------------------------------------------
-- Recusa gravar na obra além do limite e no que é dela. Arquivar a obra
-- continua livre: é um dos jeitos de sair da situação. Apagar de vez não
-- passa por aqui: a app não apaga essas linhas (só marca excluído, que é um
-- update) e o "on delete cascade" da empresa não pode esbarrar nisto.
-- security invoker: roda com o RLS de quem grava.

create function recusar_obra_so_consulta()
  returns trigger
  language plpgsql
  set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_empresa uuid;
  v_obra uuid;
begin
  if tg_table_name = 'obras' then
    -- Arquivar (ou mexer numa obra já arquivada) não é bloqueado.
    if new.arquivada_em is not null then
      return new;
    end if;
    v_empresa := old.empresa_id;
    v_obra := old.id;
  else
    v_empresa := new.empresa_id;
    v_obra := new.obra_id;
  end if;

  if public.obra_so_consulta(v_empresa, v_obra) then
    raise exception 'obra só para consulta no plano atual'
      using errcode = 'OB002';
  end if;
  return new;
end
$$;

revoke all on function recusar_obra_so_consulta() from public;

create trigger obras_so_consulta
  before update on obras
  for each row
  when (old.arquivada_em is null)
  execute function recusar_obra_so_consulta();

create trigger lancamentos_so_consulta
  before insert or update on lancamentos
  for each row execute function recusar_obra_so_consulta();

create trigger etapas_so_consulta
  before insert or update on etapas
  for each row execute function recusar_obra_so_consulta();

create trigger diario_registros_so_consulta
  before insert or update on diario_registros
  for each row execute function recusar_obra_so_consulta();

create trigger arquivos_so_consulta
  before insert or update on arquivos
  for each row execute function recusar_obra_so_consulta();

-- Donos das funções security definer --------------------------------------------
-- Trocar o dono exige que o novo dono possa criar no esquema (fora de
-- superusuário). A permissão vale só durante a troca. Depois de restaurar um
-- backup com --no-owner, rode de novo estes "alter function" (scripts/restaurar.sh).
grant create on schema public to obramed_cobranca;
alter function criar_assinatura_da_empresa() owner to obramed_cobranca;
alter function conferir_limite_de_obras() owner to obramed_cobranca;
revoke create on schema public from obramed_cobranca;
revoke all on function criar_assinatura_da_empresa(), conferir_limite_de_obras() from public;
