-- Issue 233: Pix payment for "Continuar no Pro" through the Asaas API (part of issue 199).
-- Additive migration only (expand): one new function, nothing existing changes.
--
-- link_pix_subscription: the owner created a Pix subscription at the gateway (customer and
-- subscription made by the server, no checkout page). It stores the two gateway ids, the cycle
-- and the payment method on the subscription row, so the webhook finds the company by the
-- subscription id. It never changes the plan, the status or the dates: only the webhook does,
-- from what it reads in the gateway API. Only the account owner may call it. Refused when the
-- Pro is already active or overdue (OB005): a second subscription would charge twice.

create function link_pix_subscription(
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
begin
  if p_cycle not in ('mensal', 'anual')
     or p_customer_id is null or length(p_customer_id) not between 1 and 200
     or p_subscription_id is null or length(p_subscription_id) not between 1 and 200 then
    raise exception 'invalid pix subscription' using errcode = 'OB005';
  end if;
  select a.situacao, a.gateway_assinatura_id into v_status, v_subscription_id
    from public.assinaturas a
   where a.empresa_id = v_company
     for update;
  if not found then
    raise exception 'company without subscription' using errcode = 'OB005';
  end if;
  if v_status in ('ativa', 'atrasada') then
    raise exception 'the Pro is already running' using errcode = 'OB005';
  end if;
  -- A trial with a subscription already linked (card or Pix): a second link would overwrite it
  -- and the payment of the first one would no longer find the company.
  if v_status = 'teste' and v_subscription_id is not null then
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

revoke all on function link_pix_subscription(text, text, text, text) from public;
grant execute on function link_pix_subscription(text, text, text, text) to obramed_app;

grant create on schema public to obramed_cobranca;
alter function link_pix_subscription(text, text, text, text) owner to obramed_cobranca;
revoke create on schema public from obramed_cobranca;
