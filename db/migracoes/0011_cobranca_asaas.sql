-- Assinatura do Pro pelo Asaas (#79). Migração só aditiva: colunas opcionais,
-- funções novas e plano_vigente trocada por uma versão que aceita tudo o que
-- a anterior aceitava. Nada some nem muda de tipo.
--
-- Quem grava em assinaturas continua sendo só obramed_cobranca (migração
-- 0010), pelas funções security definer deste arquivo:
--   * iniciar_checkout_do_pro: o dono vai para a página de pagamento do Asaas.
--     Guarda o id do checkout para reconhecer a empresa quando o webhook
--     chegar. Não muda o plano. Recusa um checkout com teste se o teste já
--     foi usado.
--   * iniciar_teste_com_pix: o dono começa os 14 dias sem cartão. Não passa
--     pelo Asaas: o Pix só é gerado no fim do teste, quando a pessoa toca em
--     "Pagar agora".
--   * cancelar_o_pro: o dono cancela. A app chama depois que o Asaas
--     confirmou o cancelamento (ou direto, no teste com Pix, que não tem
--     assinatura no Asaas). Só tira acesso, nunca dá.
--   * aplicar_evento_de_cobranca: o webhook. Descarta evento repetido e grava
--     o que a app leu da API do Asaas (nunca o corpo do evento).
--
-- As três primeiras conferem que quem chama é o dono da empresa da sessão
-- (membros.papel = 'dono'), além da conferência que a app já faz (#76).
--
-- Mudança de regra em plano_vigente: o Pro cancelado vale até pago_ate, sem
-- os 3 dias de carência ("volta ao free no fim do período pago"). Para as
-- outras situações o cálculo é o mesmo de antes. src/dominio/regras/planos.ts
-- muda junto, e o teste de integração confere os dois lados.

-- Colunas novas (todas opcionais) ----------------------------------------------

alter table assinaturas
  add column ciclo text check (ciclo is null or ciclo in ('mensal', 'anual')),
  add column forma_de_pagamento text
    check (forma_de_pagamento is null or forma_de_pagamento in ('cartao', 'pix')),
  -- Só os 4 últimos dígitos, que o Asaas devolve. Nunca o número do cartão.
  add column final_do_cartao text check (final_do_cartao is null or final_do_cartao ~ '^[0-9]{4}$'),
  add column proxima_cobranca timestamptz,
  -- Cobrança em aberto (Pix a pagar ou pagamento atrasado), para o "Pagar agora".
  add column cobranca_pendente_id text
    check (cobranca_pendente_id is null or length(cobranca_pendente_id) between 1 and 200),
  -- Checkout em andamento: é por ele que o webhook acha a empresa da assinatura nova.
  add column gateway_checkout_id text unique
    check (gateway_checkout_id is null or length(gateway_checkout_id) between 1 and 200);

-- O que as funções novas leem para conferir o papel de quem chama. A política
-- membros_leitura (empresa da sessão) continua valendo para obramed_cobranca.
grant select (empresa_id, usuario_id, papel) on membros to obramed_cobranca;

-- plano_vigente ------------------------------------------------------------------
-- Mesma assinatura (nome, argumento e retorno): o código que já está no ar
-- continua funcionando. Única diferença: cancelada não ganha carência.

create or replace function plano_vigente(p_empresa uuid)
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
          or (a.pago_ate is not null
              and a.pago_ate + case when a.situacao = 'cancelada' then interval '0 days'
                                    else interval '3 days' end > now()))),
    'free'::public.plano)
$$;

-- Quem chama é o dono da empresa da sessão? ---------------------------------------

create function exigir_dono_da_empresa()
  returns uuid
  language plpgsql
  stable
  set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_empresa uuid := public.empresa_atual();
begin
  if v_empresa is null or not exists (
    select 1 from public.membros m
     where m.empresa_id = v_empresa
       and m.usuario_id = public.usuario_atual()
       and m.papel = 'dono') then
    raise exception 'só o dono da conta muda o plano' using errcode = 'OB003';
  end if;
  return v_empresa;
end
$$;

-- Checkout do Asaas ------------------------------------------------------------------

create function iniciar_checkout_do_pro(
  p_gateway text,
  p_checkout_id text,
  p_com_teste boolean)
  returns void
  language plpgsql
  security definer
  set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_empresa uuid := public.exigir_dono_da_empresa();
  v_teste_ate timestamptz;
begin
  select a.teste_ate into v_teste_ate
    from public.assinaturas a
   where a.empresa_id = v_empresa
     for update;
  if not found then
    raise exception 'empresa sem assinatura' using errcode = 'OB005';
  end if;
  if p_com_teste and v_teste_ate is not null then
    raise exception 'o teste do Pro já foi usado' using errcode = 'OB004';
  end if;

  update public.assinaturas
     set gateway = p_gateway,
         gateway_checkout_id = p_checkout_id,
         atualizado_em = now()
   where empresa_id = v_empresa;
end
$$;

-- Teste com Pix ------------------------------------------------------------------------
-- 14 dias sem cartão. pago_ate = fim do teste: depois dele, os 3 dias de
-- carência são o prazo para pagar o primeiro Pix (design da #79).

create function iniciar_teste_com_pix(p_ciclo text)
  returns timestamptz
  language plpgsql
  security definer
  set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_empresa uuid := public.exigir_dono_da_empresa();
  v_teste_ate timestamptz;
  v_fim timestamptz := now() + interval '14 days';
begin
  if p_ciclo not in ('mensal', 'anual') then
    raise exception 'ciclo inválido' using errcode = 'OB005';
  end if;
  select a.teste_ate into v_teste_ate
    from public.assinaturas a
   where a.empresa_id = v_empresa
     for update;
  if not found then
    raise exception 'empresa sem assinatura' using errcode = 'OB005';
  end if;
  if v_teste_ate is not null then
    raise exception 'o teste do Pro já foi usado' using errcode = 'OB004';
  end if;
  if public.plano_vigente(v_empresa) = 'pro' then
    raise exception 'a conta já está no Pro' using errcode = 'OB005';
  end if;

  update public.assinaturas
     set plano = 'pro',
         situacao = 'teste',
         teste_ate = v_fim,
         pago_ate = v_fim,
         proxima_cobranca = v_fim,
         ciclo = p_ciclo,
         forma_de_pagamento = 'pix',
         final_do_cartao = null,
         cobranca_pendente_id = null,
         atualizado_em = now()
   where empresa_id = v_empresa;
  return v_fim;
end
$$;

-- Cancelar -----------------------------------------------------------------------------
-- O Pro vale até o fim do teste ou do período pago e depois volta ao free.
-- Devolve até quando ele vale.

create function cancelar_o_pro()
  returns timestamptz
  language plpgsql
  security definer
  set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_empresa uuid := public.exigir_dono_da_empresa();
  v_ate timestamptz;
begin
  update public.assinaturas a
     set situacao = 'cancelada',
         pago_ate = case when a.situacao = 'teste' then a.teste_ate else a.pago_ate end,
         proxima_cobranca = null,
         cobranca_pendente_id = null,
         gateway_checkout_id = null,
         atualizado_em = now()
   where a.empresa_id = v_empresa
     and a.plano = 'pro'
     and a.situacao in ('teste', 'ativa', 'atrasada')
  returning a.pago_ate into v_ate;
  if not found then
    raise exception 'não há assinatura do Pro para cancelar' using errcode = 'OB005';
  end if;
  return v_ate;
end
$$;

-- Webhook ------------------------------------------------------------------------------
-- Chamada pela rota do webhook depois de conferir o token e de ler a cobrança
-- ou a assinatura na API do Asaas. p_mudanca traz só as chaves que mudam:
-- plano, situacao, teste_ate, pago_ate, proxima_cobranca, ciclo,
-- forma_de_pagamento, final_do_cartao e cobranca_pendente_id (null limpa).
-- Qualquer outra chave é recusada. O evento é gravado na mesma transação: se
-- a mudança falhar, o evento também não fica marcado e o Asaas reenvia.
--
-- Devolve 'aplicado', 'repetido' (já processado) ou 'sem_empresa' (nenhuma
-- assinatura ou checkout conhecido: o evento fica registrado e nada muda).

create function aplicar_evento_de_cobranca(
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
  v_empresa uuid;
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

  -- Acha a empresa: primeiro pela assinatura já ligada, depois pelo checkout.
  if p_assinatura_id is not null then
    select a.empresa_id into v_empresa
      from public.assinaturas a
     where a.gateway = p_gateway and a.gateway_assinatura_id = p_assinatura_id
       for update;
  end if;
  if v_empresa is null and p_checkout_id is not null then
    select a.empresa_id into v_empresa
      from public.assinaturas a
     where a.gateway = p_gateway and a.gateway_checkout_id = p_checkout_id
       for update;
  end if;

  insert into public.eventos_de_cobranca (gateway, evento_id, empresa_id, tipo)
  values (p_gateway, p_evento_id, v_empresa, p_tipo)
  on conflict (gateway, evento_id) do nothing;
  get diagnostics v_inseridos = row_count;
  if v_inseridos = 0 then
    return 'repetido';
  end if;
  if v_empresa is null then
    return 'sem_empresa';
  end if;

  update public.assinaturas a
     set gateway_assinatura_id = coalesce(p_assinatura_id, a.gateway_assinatura_id),
         gateway_cliente_id = coalesce(p_cliente_id, a.gateway_cliente_id),
         plano = case when p_mudanca ? 'plano' then (p_mudanca ->> 'plano')::public.plano else a.plano end,
         situacao = case when p_mudanca ? 'situacao'
                         then (p_mudanca ->> 'situacao')::public.situacao_assinatura else a.situacao end,
         teste_ate = case when p_mudanca ? 'teste_ate'
                          then (p_mudanca ->> 'teste_ate')::timestamptz else a.teste_ate end,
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
   where a.empresa_id = v_empresa;
  return 'aplicado';
end
$$;

-- Permissões e donos ------------------------------------------------------------------

revoke all on function exigir_dono_da_empresa() from public;
revoke all on function iniciar_checkout_do_pro(text, text, boolean) from public;
revoke all on function iniciar_teste_com_pix(text) from public;
revoke all on function cancelar_o_pro() from public;
revoke all on function aplicar_evento_de_cobranca(text, text, text, text, text, text, jsonb) from public;

grant execute on function exigir_dono_da_empresa() to obramed_cobranca;
grant execute on function iniciar_checkout_do_pro(text, text, boolean),
                          iniciar_teste_com_pix(text),
                          cancelar_o_pro(),
                          aplicar_evento_de_cobranca(text, text, text, text, text, text, jsonb)
  to obramed_app;

grant create on schema public to obramed_cobranca;
alter function exigir_dono_da_empresa() owner to obramed_cobranca;
alter function iniciar_checkout_do_pro(text, text, boolean) owner to obramed_cobranca;
alter function iniciar_teste_com_pix(text) owner to obramed_cobranca;
alter function cancelar_o_pro() owner to obramed_cobranca;
alter function aplicar_evento_de_cobranca(text, text, text, text, text, text, jsonb) owner to obramed_cobranca;
revoke create on schema public from obramed_cobranca;
