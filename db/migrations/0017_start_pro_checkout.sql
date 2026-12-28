-- Issue 208 (part of issue 199): contract step, part 1 of 2.
--
-- start_pro_checkout: the owner goes to the gateway payment page. Same job as
-- iniciar_checkout_do_pro(text, text, boolean) but without the old "trial through the gateway"
-- flag, which no code passes as true any more. It stores the checkout id so the webhook finds
-- the company and never changes the plan. Only the account owner may call it.
--
-- iniciar_teste_com_pix(text) is dropped: the Pix trial was replaced by start_pro_trial()
-- (migration 0014) and no running version calls it. Companies already in an old Pix trial keep
-- their rows and finish the trial as before; nothing is dropped from any table.
--
-- iniciar_checkout_do_pro(text, text, boolean) stays for now: the version live in production still
-- calls it. A later migration drops it once this version is live (expand before contract).

create function start_pro_checkout(
  p_gateway text,
  p_checkout_id text)
  returns void
  language plpgsql
  security definer
  set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_company uuid := public.exigir_dono_da_empresa();
begin
  perform 1
    from public.assinaturas a
   where a.empresa_id = v_company
     for update;
  if not found then
    raise exception 'company without subscription' using errcode = 'OB005';
  end if;

  update public.assinaturas
     set gateway = p_gateway,
         gateway_checkout_id = p_checkout_id,
         atualizado_em = now()
   where empresa_id = v_company;
end
$$;

revoke all on function start_pro_checkout(text, text) from public;
grant execute on function start_pro_checkout(text, text) to obramed_app;

grant create on schema public to obramed_cobranca;
alter function start_pro_checkout(text, text) owner to obramed_cobranca;
revoke create on schema public from obramed_cobranca;

drop function iniciar_teste_com_pix(text);
