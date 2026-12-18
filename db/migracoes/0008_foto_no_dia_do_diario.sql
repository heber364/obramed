-- Issue #72: a foto fica ligada ao dia do diário, não ao dia do envio.
-- Migração só aditiva (expandir): o código que está no ar continua funcionando.
--
-- O engenheiro tira as fotos do dia 10 e às vezes só envia no dia 11. Até
-- aqui o dia da foto saía de criado_em em São Paulo, inclusive no link do
-- dono. Agora cada foto guarda o dia do diário a que pertence.
--
-- Data e não chave para diario_registros: a foto pode existir num dia ainda
-- sem registro escrito, e não some se o registro for apagado ou mudar de dia.
--
-- Fotos antigas ficam no mesmo dia em que já apareciam (criado_em em São
-- Paulo). Foto nova enviada pelo código antigo, que não manda o dia, ganha o
-- dia de hoje em São Paulo pelo default, que é o comportamento de hoje.
-- A migração roda numa transação: o ALTER segura a tabela até o fim, então
-- nenhuma foto entra sem dia entre o update e o not null.

alter table arquivos add column data_do_diario date;

update arquivos set data_do_diario = (criado_em at time zone 'America/Sao_Paulo')::date;

alter table arquivos
  alter column data_do_diario set default ((now() at time zone 'America/Sao_Paulo')::date),
  alter column data_do_diario set not null,
  add constraint arquivos_data_do_diario_valida check (data_do_diario >= date '2000-01-01');

-- A tela do diário lista as fotos de um dia; o link do dono, as de cada dia.
create index arquivos_obra_dia on arquivos (empresa_id, obra_id, data_do_diario)
  where excluido_em is null;

-- A app pode mover a foto para outro dia, e só isso além da exclusão.
grant update (data_do_diario) on arquivos to obramed_app;

-- O link do dono passa a agrupar as fotos por data_do_diario.
grant select (data_do_diario) on arquivos to obramed_link;

-- obra_do_link -----------------------------------------------------------------
-- Igual à 0007, com uma troca: as fotos de cada dia são as fotos da obra
-- ligadas àquele dia do diário (data_do_diario), não as enviadas nele.
-- "create or replace" mantém o dono (obramed_link) e as permissões da 0007.

create or replace function obra_do_link(p_token_hash bytea, p_dias_antes date default null)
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
                      and a.data_do_diario = p.data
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
