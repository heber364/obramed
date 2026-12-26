-- Issue 201: start the Pro trial with no card and no Pix (part of issue 199).
-- Additive migration only (expand). Nothing the running code uses is changed or removed:
-- iniciar_teste_com_pix and iniciar_checkout_do_pro stay as they are, because the code in
-- production still calls them. They go away in the contract issue.
--
-- start_pro_trial(): the owner starts 14 days of Pro. Day 1 is today and day 14 is the
-- last day (end of the day in São Paulo). The first charge, if there is one, is on day 15.
-- pago_ate stays null, so plano_vigente gives Free right after teste_ate, with no grace.

create function start_pro_trial()
  returns timestamptz
  language plpgsql
  security definer
  set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_company uuid := public.exigir_dono_da_empresa();
  v_trial_ends_at timestamptz;
  v_end timestamptz :=
    ((now() at time zone 'America/Sao_Paulo')::date + 13 + time '23:59:59.999') at time zone 'America/Sao_Paulo';
begin
  select a.teste_ate into v_trial_ends_at
    from public.assinaturas a
   where a.empresa_id = v_company
     for update;
  if not found then
    raise exception 'company without subscription' using errcode = 'OB005';
  end if;
  if v_trial_ends_at is not null then
    raise exception 'the Pro trial was already used' using errcode = 'OB004';
  end if;
  if public.plano_vigente(v_company) = 'pro' then
    raise exception 'the account is already on Pro' using errcode = 'OB005';
  end if;

  update public.assinaturas
     set plano = 'pro',
         situacao = 'teste',
         teste_ate = v_end,
         pago_ate = null,
         proxima_cobranca = null,
         ciclo = null,
         forma_de_pagamento = null,
         final_do_cartao = null,
         cobranca_pendente_id = null,
         atualizado_em = now()
   where empresa_id = v_company;
  return v_end;
end
$$;

-- aplicar_evento_de_cobranca, same signature: a teste_ate that is already set is never
-- pushed later by an event. Without this, a checkout opened on day 1 could rewrite the end
-- of the trial (the rule "SUBSCRIPTION_CREATED with a gap of 13 days or more is a trial").
-- An earlier date is still accepted, and a null one never erases it.
create or replace function aplicar_evento_de_cobranca(
  p_gateway text,
  p_evento_id text,
  p_tipo text,
  p_checkout_id text,
  p_assinatura_id text,
  p_cliente_id text,
  p_mudanca jsonb)
  returns text
  language plpgsql
  security definer
  set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_company uuid;
  v_inseridos integer;
  v_chave text;
begin
  if p_mudanca is null or jsonb_typeof(p_mudanca) <> 'object' then
    raise exception 'mudança inválida' using errcode = 'OB005';
  end if;
  for v_chave in select jsonb_object_keys(p_mudanca) loop
    if v_chave not in ('plano', 'situacao', 'teste_ate', 'pago_ate', 'proxima_cobranca', 'ciclo',
                       'forma_de_pagamento', 'final_do_cartao', 'cobranca_pendente_id') then
      raise exception 'campo não permitido: %', v_chave using errcode = 'OB005';
    end if;
  end loop;

  if p_assinatura_id is not null then
    select a.empresa_id into v_company
      from public.assinaturas a
     where a.gateway = p_gateway and a.gateway_assinatura_id = p_assinatura_id
       for update;
  end if;
  if v_company is null and p_checkout_id is not null then
    select a.empresa_id into v_company
      from public.assinaturas a
     where a.gateway = p_gateway and a.gateway_checkout_id = p_checkout_id
       for update;
  end if;

  insert into public.eventos_de_cobranca (gateway, evento_id, empresa_id, tipo)
  values (p_gateway, p_evento_id, v_company, p_tipo)
  on conflict (gateway, evento_id) do nothing;
  get diagnostics v_inseridos = row_count;
  if v_inseridos = 0 then
    return 'repetido';
  end if;
  if v_company is null then
    return 'sem_empresa';
  end if;

  update public.assinaturas a
     set gateway_assinatura_id = coalesce(p_assinatura_id, a.gateway_assinatura_id),
         gateway_cliente_id = coalesce(p_cliente_id, a.gateway_cliente_id),
         plano = case when p_mudanca ? 'plano' then (p_mudanca ->> 'plano')::public.plano else a.plano end,
         situacao = case when p_mudanca ? 'situacao'
                         then (p_mudanca ->> 'situacao')::public.situacao_assinatura else a.situacao end,
         teste_ate = case when p_mudanca ? 'teste_ate'
                          then coalesce(least(a.teste_ate, (p_mudanca ->> 'teste_ate')::timestamptz),
                                        a.teste_ate, (p_mudanca ->> 'teste_ate')::timestamptz)
                          else a.teste_ate end,
         pago_ate = case when p_mudanca ? 'pago_ate'
                         then (p_mudanca ->> 'pago_ate')::timestamptz else a.pago_ate end,
         proxima_cobranca = case when p_mudanca ? 'proxima_cobranca'
                                 then (p_mudanca ->> 'proxima_cobranca')::timestamptz
                                 else a.proxima_cobranca end,
         ciclo = case when p_mudanca ? 'ciclo' then p_mudanca ->> 'ciclo' else a.ciclo end,
         forma_de_pagamento = case when p_mudanca ? 'forma_de_pagamento'
                                   then p_mudanca ->> 'forma_de_pagamento' else a.forma_de_pagamento end,
         final_do_cartao = case when p_mudanca ? 'final_do_cartao'
                                then p_mudanca ->> 'final_do_cartao' else a.final_do_cartao end,
         cobranca_pendente_id = case when p_mudanca ? 'cobranca_pendente_id'
                                     then p_mudanca ->> 'cobranca_pendente_id' else a.cobranca_pendente_id end,
         atualizado_em = now()
   where a.empresa_id = v_company;
  return 'aplicado';
end
$$;

-- Permissions and owners, same as the other billing functions (0011). create or replace
-- keeps the owner and the grants of aplicar_evento_de_cobranca.
revoke all on function start_pro_trial() from public;
grant execute on function start_pro_trial() to obramed_app;

grant create on schema public to obramed_cobranca;
alter function start_pro_trial() owner to obramed_cobranca;
revoke create on schema public from obramed_cobranca;
