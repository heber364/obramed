-- Issue #73: equipe com nome e função, e quem veio em cada dia.
-- Migração só aditiva. Nada aqui apaga ou muda dado que já existe.
--
-- Design na issue (18/12): a equipe é da conta e serve para todas as obras
-- (decisão do Héber). Cada pessoa tem nome e função. No dia do diário, a
-- pessoa marca quem veio e soma os "outros sem cadastro"; o número que já
-- existe em diario_registros.equipe passa a ser marcados + avulsos (a regra
-- grava). Quem não quer cadastrar ninguém continua só com o número.
--
-- "Tirar da equipe" não apaga a pessoa: marca arquivada_em, e os dias antigos
-- em que ela aparece continuam iguais. Por isso a presença guarda a função que
-- a pessoa tinha no dia: trocar a função hoje não reescreve o passado.
--
-- Nome de trabalhador é dado pessoal (LGPD). Decisão do Héber (18/12): o link
-- do dono mostra só a função, e o PDF do diário segue a mesma regra. O nome só
-- aparece dentro da app, para quem é da empresa. Por isso obramed_link não tem
-- permissão nenhuma em equipe_pessoas e lê de diario_presencas só registro e
-- função (grant por coluna): mesmo um erro na função não consegue devolver o
-- nome.
--
-- Isolamento nas três camadas de sempre: RLS ligado e forçado, chaves
-- estrangeiras compostas com empresa_id e filtro por empresa_id no adaptador.

create table equipe_pessoas (
  id            uuid primary key default gen_random_uuid(),
  empresa_id    uuid not null default empresa_atual() references empresas (id) on delete cascade,
  nome          text not null check (length(nome) <= 80 and btrim(nome) <> ''),
  funcao        text not null check (length(funcao) <= 60 and btrim(funcao) <> ''),
  criado_em     timestamptz not null default now(),
  arquivada_em  timestamptz,
  constraint equipe_pessoas_id_da_empresa unique (empresa_id, id)
);

create index equipe_pessoas_ativas on equipe_pessoas (empresa_id, nome) where arquivada_em is null;

alter table equipe_pessoas enable row level security;
alter table equipe_pessoas force row level security;
create policy equipe_pessoas_isolamento on equipe_pessoas
  using (empresa_id = empresa_atual())
  with check (empresa_id = empresa_atual());

-- Sem DELETE: tirar da equipe é arquivar.
grant select, insert on equipe_pessoas to obramed_app;
grant update (nome, funcao, arquivada_em) on equipe_pessoas to obramed_app;

create table diario_presencas (
  empresa_id   uuid not null default empresa_atual(),
  registro_id  uuid not null,
  pessoa_id    uuid not null,
  -- A função da pessoa no dia, copiada do cadastro quando ela foi marcada.
  funcao       text not null check (length(funcao) <= 60 and btrim(funcao) <> ''),
  primary key (empresa_id, registro_id, pessoa_id),
  constraint diario_presencas_registro_da_empresa foreign key (empresa_id, registro_id)
    references diario_registros (empresa_id, id) on delete cascade,
  constraint diario_presencas_pessoa_da_empresa foreign key (empresa_id, pessoa_id)
    references equipe_pessoas (empresa_id, id)
);

create index diario_presencas_pessoa on diario_presencas (empresa_id, pessoa_id);

alter table diario_presencas enable row level security;
alter table diario_presencas force row level security;
create policy diario_presencas_isolamento on diario_presencas
  using (empresa_id = empresa_atual())
  with check (empresa_id = empresa_atual());

-- A lista do dia é salva inteira: a app apaga quem saiu e grava quem entrou
-- na mesma transação. Sem UPDATE.
grant select, insert, delete on diario_presencas to obramed_app;

-- O link do dono lê só a função (veja o topo).
grant select (empresa_id, registro_id, funcao) on diario_presencas to obramed_link;
grant select (id) on diario_registros to obramed_link;

-- obra_do_link -----------------------------------------------------------------
-- Igual à 0008, com um campo a mais em cada dia: "funcoes", as funções de quem
-- veio no dia com quantas pessoas em cada uma, da mais numerosa para a menos
-- (empate em ordem alfabética). Quem veio "sem cadastro" entra só no total.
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
        select d.id, d.data, d.clima, d.equipe, d.servicos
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
                 -- Só a função e quantas pessoas em cada uma, nunca o nome
                 -- (decisão do Héber, 18/12): obramed_link nem lê equipe_pessoas.
                 'funcoes', coalesce((
                   select jsonb_agg(
                            jsonb_build_object('funcao', f.funcao, 'quantidade', f.quantidade)
                            order by f.quantidade desc, f.funcao
                          )
                     from (
                       select pr.funcao, count(*)::integer as quantidade
                         from public.diario_presencas pr
                        where pr.empresa_id = v_empresa and pr.registro_id = p.id
                        group by pr.funcao
                     ) f
                 ), '[]'::jsonb),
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
