-- Feature 5 (#15): link do dono da obra.
-- Migração só aditiva. Nada aqui apaga ou muda dado que já existe.
--
-- O dono da obra abre /d/<token> sem conta. O banco guarda só o sha256 do
-- token (32 bytes), como nas sessões: se o banco vazar, os links continuam
-- secretos.
--
-- A leitura pública passa por duas funções security definer, a única exceção
-- ao "tudo por naEmpresa". Elas rodam como o papel obramed_link, que NÃO tem
-- BYPASSRLS: as políticas de sempre continuam valendo. A função acha o link
-- pelo hash (política só de leitura, só para obramed_link), confere se ele
-- vale e então define app.empresa_id com a empresa do link. Antes de
-- devolver, a função põe app.empresa_id e app.usuario_id de volta no valor de
-- quem chamou. Se der erro, o Postgres desfaz o set_config junto com a
-- transação (ou o savepoint), então o valor também não vaza.
--
-- Por que não "set app.empresa_id = ''" na declaração da função: no Neon o
-- dono do banco não é superusuário, e desde o Postgres 15 só superusuário pode
-- gravar parâmetro próprio (app.*) em CREATE FUNCTION ... SET ou ALTER ROLE
-- ... SET ("permission denied to set parameter"). A CI migra com um dono sem
-- superusuário para pegar isso.
--
-- Defesa em camadas:
--   * obramed_link só lê as colunas que as funções usam (grant por coluna):
--     endereço, valor previsto, categoria, descrição e quem registrou ficam de
--     fora mesmo que alguém mude o SQL da função por engano.
--   * search_path fixo com pg_temp no fim e nomes com esquema: quem chama não
--     consegue trocar uma tabela por uma temporária com o mesmo nome.
--   * Toda consulta da função filtra também por empresa_id e obra_id do link,
--     para a resposta continuar certa se a função for restaurada com outro
--     dono (pg_restore --no-owner). Depois de restaurar, rode de novo os
--     "alter function ... owner to obramed_link" do fim deste arquivo.
--   * Lista fechada de campos: nome da obra, nome da empresa, início, % da
--     obra, total gasto (uma soma, nunca lançamentos), última atualização e o
--     diário com os ids das fotos (UUID aleatório). Token errado, vencido,
--     revogado ou de obra arquivada dá a mesma resposta: null.

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'obramed_link') then
    create role obramed_link nologin nosuperuser nocreatedb nocreaterole nobypassrls;
  end if;
end
$$;

-- Quem migra precisa poder assumir o papel para torná-lo dono das funções
-- (no Neon, quem cria o papel só recebe a opção de administrá-lo).
grant obramed_link to current_user;

create table links_do_dono (
  id            uuid primary key default gen_random_uuid(),
  empresa_id    uuid not null default empresa_atual() references empresas (id) on delete cascade,
  obra_id       uuid not null,
  token_hash    bytea not null unique check (length(token_hash) = 32),
  vale_ate      timestamptz not null,
  criado_por    uuid default usuario_atual() references usuarios (id) on delete set null,
  criado_em     timestamptz not null default clock_timestamp(),
  revogado_por  uuid references usuarios (id) on delete set null,
  revogado_em   timestamptz,
  constraint links_do_dono_obra_da_empresa foreign key (empresa_id, obra_id)
    references obras (empresa_id, id),
  -- Teto de 1 ano, também para "até arquivar a obra" (decisão do Héber).
  constraint links_do_dono_validade check (vale_ate > criado_em and vale_ate <= criado_em + interval '366 days')
);

-- Um link ativo por obra. Gerar um novo revoga o anterior na mesma transação.
create unique index links_do_dono_um_ativo on links_do_dono (empresa_id, obra_id)
  where revogado_em is null;

alter table links_do_dono enable row level security;
alter table links_do_dono force row level security;
create policy links_do_dono_isolamento on links_do_dono
  using (empresa_id = empresa_atual())
  with check (empresa_id = empresa_atual());
-- Só o papel das funções acha um link de qualquer empresa, e só para ler.
create policy links_do_dono_pelo_hash on links_do_dono for select to obramed_link
  using (true);

-- A aplicação gera e revoga; não apaga e não muda token, obra ou validade.
grant select, insert on links_do_dono to obramed_app;
grant update (revogado_por, revogado_em) on links_do_dono to obramed_app;

-- Permissões do papel das funções: só o que elas leem.
grant usage on schema public to obramed_link;
grant execute on function empresa_atual(), usuario_atual() to obramed_link;
grant select (id, empresa_id, obra_id, token_hash, vale_ate, revogado_em) on links_do_dono to obramed_link;
grant select (id, nome) on empresas to obramed_link;
grant select (id, empresa_id, nome, inicio, arquivada_em) on obras to obramed_link;
grant select (empresa_id, obra_id, tipo, valor_centavos, criado_em, alterado_em, excluido_em)
  on lancamentos to obramed_link;
grant select (empresa_id, obra_id, peso, percentual_concluido, criado_em, alterado_em, arquivada_em)
  on etapas to obramed_link;
grant select (empresa_id, obra_id, data, clima, equipe, servicos, criado_em, alterado_em)
  on diario_registros to obramed_link;
grant select (id, empresa_id, obra_id, chave, chave_miniatura, tipo, tipo_miniatura, criado_em, excluido_em)
  on arquivos to obramed_link;

-- obra_do_link -----------------------------------------------------------------
-- p_dias_antes: o diário vem em páginas de 10 dias, dos mais novos para os mais
-- velhos, antes desta data (null = desde hoje). Fica limitado entre 01/01/2000
-- e amanhã: o diário aceita dias anteriores ao início da obra (registro
-- atrasado), então o piso é uma data fixa e não o início.
-- As fotos de cada dia são as fotos da obra enviadas naquele dia (horário de
-- São Paulo).

create function obra_do_link(p_token_hash bytea, p_dias_antes date default null)
  returns jsonb
  language plpgsql
  security definer
  set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_empresa  uuid;
  v_obra_id  uuid;
  v_nome     text;
  v_inicio   date;
  v_hoje     date := (now() at time zone 'America/Sao_Paulo')::date;
  v_antes    date;
  v_empresa_nome text;
  v_total    bigint;
  v_pct      integer;
  v_atualizado timestamptz;
  v_dias     jsonb;
  v_mais     boolean;
  -- Valores de quem chamou, para devolver na saída (veja o topo do arquivo).
  v_ctx_empresa text := current_setting('app.empresa_id', true);
  v_ctx_usuario text := current_setting('app.usuario_id', true);
  v_resultado jsonb;
begin
  perform set_config('app.empresa_id', '', true);
  perform set_config('app.usuario_id', '', true);

  <<corpo>>
  begin
    if p_token_hash is null or length(p_token_hash) <> 32 then
      exit corpo;
    end if;

    select l.empresa_id, l.obra_id into v_empresa, v_obra_id
      from public.links_do_dono l
     where l.token_hash = p_token_hash
       and l.revogado_em is null
       and l.vale_ate > now();
    if not found then
      exit corpo;
    end if;

    -- Daqui em diante, as políticas de sempre: só a empresa do link.
    perform set_config('app.empresa_id', v_empresa::text, true);

    select o.nome, o.inicio
      into v_nome, v_inicio
      from public.obras o
     where o.id = v_obra_id and o.empresa_id = v_empresa and o.arquivada_em is null;
    if not found then
      exit corpo;
    end if;

    select e.nome into v_empresa_nome from public.empresas e where e.id = v_empresa;

    select coalesce(sum(l.valor_centavos), 0)::bigint into v_total
      from public.lancamentos l
     where l.empresa_id = v_empresa and l.obra_id = v_obra_id
       and l.tipo = 'despesa' and l.excluido_em is null;

    -- Mesma regra de percentualDaObra (src/dominio/regras/etapas.ts): soma de
    -- peso × percentual ÷ 100 para baixo; 100 só com todas as etapas em 100.
    select case
             when count(*) = 0 then null
             when least(100, sum(et.peso * et.percentual_concluido) / 100) = 100
                  and bool_or(et.percentual_concluido < 100) then 99
             else least(100, sum(et.peso * et.percentual_concluido) / 100)
           end
      into v_pct
      from public.etapas et
     where et.empresa_id = v_empresa and et.obra_id = v_obra_id and et.arquivada_em is null;

    select greatest(
             (select max(greatest(l.criado_em, coalesce(l.alterado_em, l.criado_em)))
                from public.lancamentos l
               where l.empresa_id = v_empresa and l.obra_id = v_obra_id and l.excluido_em is null),
             (select max(greatest(d.criado_em, coalesce(d.alterado_em, d.criado_em)))
                from public.diario_registros d
               where d.empresa_id = v_empresa and d.obra_id = v_obra_id),
             (select max(greatest(et.criado_em, coalesce(et.alterado_em, et.criado_em)))
                from public.etapas et
               where et.empresa_id = v_empresa and et.obra_id = v_obra_id and et.arquivada_em is null),
             (select max(a.criado_em)
                from public.arquivos a
               where a.empresa_id = v_empresa and a.obra_id = v_obra_id and a.excluido_em is null)
           )
      into v_atualizado;

    v_antes := least(coalesce(p_dias_antes, v_hoje + 1), v_hoje + 1);
    if v_antes <= date '2000-01-01' then
      v_dias := '[]'::jsonb;
      v_mais := false;
    else
      with pagina as (
        select d.data, d.clima, d.equipe, d.servicos
          from public.diario_registros d
         where d.empresa_id = v_empresa and d.obra_id = v_obra_id and d.data < v_antes
         order by d.data desc
         limit 11
      )
      select coalesce(jsonb_agg(
               jsonb_build_object(
                 'data', p.data,
                 'clima', p.clima,
                 'equipe', p.equipe,
                 'servicos', p.servicos,
                 'fotos', coalesce((
                   select jsonb_agg(a.id order by a.criado_em)
                     from public.arquivos a
                    where a.empresa_id = v_empresa and a.obra_id = v_obra_id
                      and a.excluido_em is null
                      and (a.criado_em at time zone 'America/Sao_Paulo')::date = p.data
                 ), '[]'::jsonb)
               ) order by p.data desc
             ) filter (where p.n <= 10), '[]'::jsonb),
             count(*) > 10
        into v_dias, v_mais
        from (select pagina.*, row_number() over (order by pagina.data desc) as n from pagina) p;
    end if;

    v_resultado := jsonb_build_object(
      'obra', v_nome,
      'empresa', v_empresa_nome,
      'inicio', v_inicio,
      'percentual', v_pct,
      'totalGastoCentavos', v_total,
      'atualizadoEm', v_atualizado,
      'dias', v_dias,
      'maisDias', v_mais
    );
  end corpo;

  perform set_config('app.empresa_id', coalesce(v_ctx_empresa, ''), true);
  perform set_config('app.usuario_id', coalesce(v_ctx_usuario, ''), true);
  return v_resultado;
end
$$;

-- foto_do_link -----------------------------------------------------------------
-- Chave e tipo de uma foto, só se o link vale e a foto é da obra do link e não
-- foi excluída. Senão, null.

create function foto_do_link(p_token_hash bytea, p_arquivo_id uuid)
  returns jsonb
  language plpgsql
  security definer
  set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_empresa uuid;
  v_obra_id uuid;
  v_foto    jsonb;
  -- Valores de quem chamou, para devolver na saída (veja o topo do arquivo).
  v_ctx_empresa text := current_setting('app.empresa_id', true);
  v_ctx_usuario text := current_setting('app.usuario_id', true);
  v_resultado jsonb;
begin
  perform set_config('app.empresa_id', '', true);
  perform set_config('app.usuario_id', '', true);

  <<corpo>>
  begin
    if p_token_hash is null or length(p_token_hash) <> 32 or p_arquivo_id is null then
      exit corpo;
    end if;

    select l.empresa_id, l.obra_id into v_empresa, v_obra_id
      from public.links_do_dono l
     where l.token_hash = p_token_hash
       and l.revogado_em is null
       and l.vale_ate > now();
    if not found then
      exit corpo;
    end if;

    perform set_config('app.empresa_id', v_empresa::text, true);

    select jsonb_build_object(
             'chave', a.chave,
             'tipo', a.tipo,
             'chaveMiniatura', a.chave_miniatura,
             'tipoMiniatura', a.tipo_miniatura
           )
      into v_foto
      from public.arquivos a
      join public.obras o on o.empresa_id = a.empresa_id and o.id = a.obra_id
     where a.id = p_arquivo_id
       and a.empresa_id = v_empresa and a.obra_id = v_obra_id
       and a.excluido_em is null
       and o.arquivada_em is null;
    v_resultado := v_foto;
  end corpo;

  perform set_config('app.empresa_id', coalesce(v_ctx_empresa, ''), true);
  perform set_config('app.usuario_id', coalesce(v_ctx_usuario, ''), true);
  return v_resultado;
end
$$;

-- Trocar o dono exige que o novo dono possa criar no esquema (fora de
-- superusuário). A permissão vale só durante a troca.
grant create on schema public to obramed_link;
alter function obra_do_link(bytea, date) owner to obramed_link;
alter function foto_do_link(bytea, uuid) owner to obramed_link;
revoke create on schema public from obramed_link;
revoke all on function obra_do_link(bytea, date) from public;
revoke all on function foto_do_link(bytea, uuid) from public;
grant execute on function obra_do_link(bytea, date) to obramed_app;
grant execute on function foto_do_link(bytea, uuid) to obramed_app;
