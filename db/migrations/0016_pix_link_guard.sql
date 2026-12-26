-- Issue 233 follow-up (review of PR 238): link_pix_subscription refuses a second link while a
-- running trial already has a subscription linked (card or Pix); an expired trial may link again. Without it, a second call overwrote
-- the first ids and the payment of the first subscription no longer found the company.
-- It only refuses while the trial is still running: after it ends without payment the person can try
-- again, and the new subscription replaces the old one.
-- Same signature as in 0015, so create or replace keeps the owner and the grants. Additive only.

create or replace function link_pix_subscription(
  p_gateway text,
  p_customer_id text,
  p_subscription_id text,
  p_cycle text)
  returns void
  language plpgsql
  security definer
  set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_company uuid := public.exigir_dono_da_empresa();
  v_status public.situacao_assinatura;
  v_subscription_id text;
  v_trial_ends_at timestamptz;
begin
  if p_cycle not in ('mensal', 'anual')
     or p_customer_id is null or length(p_customer_id) not between 1 and 200
     or p_subscription_id is null or length(p_subscription_id) not between 1 and 200 then
    raise exception 'invalid pix subscription' using errcode = 'OB005';
  end if;
  select a.situacao, a.gateway_assinatura_id, a.teste_ate into v_status, v_subscription_id, v_trial_ends_at
    from public.assinaturas a
   where a.empresa_id = v_company
     for update;
  if not found then
    raise exception 'company without subscription' using errcode = 'OB005';
  end if;
  if v_status in ('ativa', 'atrasada') then
    raise exception 'the Pro is already running' using errcode = 'OB005';
  end if;
  if v_status = 'teste' and v_trial_ends_at > now() and v_subscription_id is not null then
    raise exception 'a subscription is already linked' using errcode = 'OB005';
  end if;

  update public.assinaturas
     set gateway = p_gateway,
         gateway_cliente_id = p_customer_id,
         gateway_assinatura_id = p_subscription_id,
         ciclo = p_cycle,
         forma_de_pagamento = 'pix',
         atualizado_em = now()
   where empresa_id = v_company;
end
$$;
