import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { GatewaySubscription, GatewayCharge } from '@/domain/billing';
import { GatewayUnavailable } from '@/domain/billing';
import type { CompanyContext } from '@/domain/entities';
import type { Data } from '@/domain/repositories';
import {
  openCheckout,
  cancelPro,
  endOfDay,
  checkoutRequest,
  PRO_PRICES,
  processNotice,
  addCycle,
  addDays,
  type GatewayNotice,
} from '@/domain/rules/billing';
import {
  SubscriptionInOtherStatus,
  currentPlan,
  OnlyOwnerChangesPlan,
  TrialAlreadyUsed,
} from '@/domain/rules/plans';
import { todayInSaoPaulo } from '@/lib/dates';
import { criarDadosEmMemoria } from '@/infra/memory/memory-data';
import { criarGatewayEmMemoria, type GatewayEmMemoria } from '@/infra/memory/memory-gateway';

const ORIGEM = 'https://obramed.teste';
const DIA = 24 * 60 * 60 * 1000;
const hoje = todayInSaoPaulo();

async function cenario() {
  const d = criarDadosEmMemoria();
  const g = criarGatewayEmMemoria();
  const userId = randomUUID();
  const companyId = randomUUID();
  await d.createAccount({
    userId: userId,
    companyId: companyId,
    email: `${userId}@teste.invalid`,
    name: 'Pessoa de teste',
    passwordHash: 'hash-de-teste',
    companyName: 'Empresa de teste',
  });
  return { d, g, ctx: { companyId: companyId, userId: userId } as CompanyContext };
}

const aviso = (a: Partial<GatewayNotice>): GatewayNotice => ({
  id: `evt_${randomUUID()}`,
  type: 'PAYMENT_CONFIRMED',
  chargeId: null,
  subscriptionId: null,
  ...a,
});

function assinaturaNoGateway(checkoutId: string, a: Partial<GatewaySubscription> = {}): GatewaySubscription {
  return {
    id: `sub_${randomUUID().slice(0, 8)}`,
    customerId: 'cus_teste',
    checkoutId,
    cycle: 'mensal',
    amountCents: PRO_PRICES.mensal,
    method: 'cartao',
    createdOn: hoje,
    nextChargeDate: hoje,
    active: true,
    ...a,
  };
}

function cobrancaNoGateway(assinaturaId: string, c: Partial<GatewayCharge> = {}): GatewayCharge {
  return {
    id: `pay_${randomUUID().slice(0, 8)}`,
    subscriptionId: assinaturaId,
    checkoutId: null,
    customerId: 'cus_teste',
    amountCents: PRO_PRICES.mensal,
    method: 'cartao',
    status: 'paga',
    dueDate: hoje,
    cardLast4: '4242',
    invoiceUrl: null,
    removed: false,
    ...c,
  };
}

/** Abre o checkout e põe no gateway a assinatura que a pessoa fez lá. */
async function assinou(
  d: Data,
  g: GatewayEmMemoria,
  ctx: CompanyContext,
  comTeste: boolean,
  a: Partial<GatewaySubscription> = {},
) {
  await openCheckout(d, ctx, g, { cycle: a.cycle ?? 'mensal', withTrial: comTeste, origin: ORIGEM });
  const checkoutId = [...g.checkouts.keys()].at(-1) as string;
  const sub = assinaturaNoGateway(checkoutId, {
    nextChargeDate: comTeste ? addDays(hoje, 14) : hoje,
    ...a,
  });
  g.assinaturas.set(sub.id, sub);
  expect(
    await processNotice(aviso({ type: 'SUBSCRIPTION_CREATED', subscriptionId: sub.id }), g, d.billing),
  ).toBe('aplicado');
  return sub;
}

describe('datas da cobrança (#79)', () => {
  it('soma dias e ciclos, com fim de mês', () => {
    expect(addDays('2026-12-25', 14)).toBe('2027-01-08');
    expect(addCycle('2027-01-31', 'mensal')).toBe('2027-02-28');
    expect(addCycle('2028-01-31', 'mensal')).toBe('2028-02-29');
    expect(addCycle('2028-02-29', 'anual')).toBe('2029-02-28');
    expect(addCycle('2026-12-18', 'mensal')).toBe('2027-01-18');
  });

  it('vale até o fim do dia em São Paulo', () => {
    expect(endOfDay('2027-01-08').toISOString()).toBe('2027-01-09T02:59:59.999Z');
  });
});

describe('pedido da página de pagamento (#79)', () => {
  const agora = new Date('2026-12-18T15:00:00Z');

  it('com teste: só cartão, primeira cobrança no fim dos 14 dias', () => {
    const p = checkoutRequest('mensal', true, ORIGEM, agora);
    expect(p).toMatchObject({
      methods: ['cartao'],
      firstChargeDate: '2027-01-01',
      amountCents: 7990,
      cycle: 'mensal',
    });
    expect(p.returnUrls.success).toBe('https://obramed.teste/plano/retorno?pagamento=feito');
  });

  it('sem teste: cartão ou Pix, cobrança hoje; anual R$ 799', () => {
    expect(checkoutRequest('anual', false, ORIGEM, agora)).toMatchObject({
      methods: ['cartao', 'pix'],
      firstChargeDate: '2026-12-18',
      amountCents: 79900,
    });
  });

  it('só devolve a pessoa para https (ou localhost em desenvolvimento)', () => {
    expect(() => checkoutRequest('mensal', false, 'http://obramed.teste', agora)).toThrow();
    expect(checkoutRequest('mensal', false, 'http://localhost:3000/x', agora).returnUrls.cancelled).toBe(
      'http://localhost:3000/plano/retorno?pagamento=cancelado',
    );
  });
});

describe('abrir o checkout (#79)', () => {
  it('guarda o checkout e devolve o link do gateway, sem mudar o plano', async () => {
    const { d, g, ctx } = await cenario();
    const link = await openCheckout(d, ctx, g, { cycle: 'mensal', withTrial: true, origin: ORIGEM });
    expect(link).toMatch(/^https:\/\/sandbox\.asaas\.com\//);
    expect(g.checkouts.size).toBe(1);
    expect(await d.forCompany(ctx, (r) => r.subscription.forCompany())).toMatchObject({ plan: 'free' });
    expect(await d.forCompany(ctx, (r) => r.subscription.billing())).toMatchObject({ gateway: 'asaas' });
  });

  it('quem não é dono nem chega ao gateway', async () => {
    const a = await cenario();
    const b = await cenario();
    const deFora = { companyId: a.ctx.companyId, userId: b.ctx.userId };
    await expect(
      openCheckout(a.d, deFora, a.g, { cycle: 'mensal', withTrial: false, origin: ORIGEM }),
    ).rejects.toBeInstanceOf(OnlyOwnerChangesPlan);
    expect(a.g.checkouts.size).toBe(0);
  });

  it('o teste é uma vez só, e quem já está no Pro não abre outra assinatura', async () => {
    const { d, g, ctx } = await cenario();
    await assinou(d, g, ctx, true);
    await expect(
      openCheckout(d, ctx, g, { cycle: 'mensal', withTrial: true, origin: ORIGEM }),
    ).rejects.toBeInstanceOf(TrialAlreadyUsed);
    await expect(
      openCheckout(d, ctx, g, { cycle: 'anual', withTrial: false, origin: ORIGEM }),
    ).rejects.toBeInstanceOf(SubscriptionInOtherStatus);
    expect(g.checkouts.size).toBe(1);
  });

  it('no teste com Pix, o pagamento do fim do teste abre o checkout', async () => {
    const { d, g, ctx } = await cenario();
    await d.forCompany(ctx, (r) => r.subscription.startPixTrial('mensal'));
    await openCheckout(d, ctx, g, { cycle: 'mensal', withTrial: false, origin: ORIGEM });
    expect([...g.checkouts.values()][0]?.methods).toEqual(['cartao', 'pix']);
  });
});

describe('avisos do webhook (#79)', () => {
  it('assinatura com cartão no teste: Pro por 14 dias; o mesmo aviso de novo não muda nada', async () => {
    const { d, g, ctx } = await cenario();
    const sub = await assinou(d, g, ctx, true);
    const fim = endOfDay(addDays(hoje, 14));
    expect(await d.forCompany(ctx, (r) => r.subscription.forCompany())).toEqual({
      plan: 'pro',
      status: 'teste',
      trialEndsAt: fim,
      paidUntil: fim,
    });
    const repetido = aviso({ type: 'SUBSCRIPTION_CREATED', subscriptionId: sub.id });
    expect(await processNotice(repetido, g, d.billing)).toBe('aplicado');
    expect(await processNotice(repetido, g, d.billing)).toBe('repetido');
  });

  it('aviso falso com o token certo e cobrança que não existe não libera nada', async () => {
    const { d, g, ctx } = await cenario();
    await openCheckout(d, ctx, g, { cycle: 'mensal', withTrial: false, origin: ORIGEM });
    expect(
      await processNotice(aviso({ type: 'PAYMENT_CONFIRMED', chargeId: 'pay_nao_existe' }), g, d.billing),
    ).toBe('ignorado');
    expect(
      await processNotice(
        aviso({ type: 'SUBSCRIPTION_CREATED', subscriptionId: 'sub_nao_existe' }),
        g,
        d.billing,
      ),
    ).toBe('ignorado');
    expect(await d.forCompany(ctx, (r) => r.subscription.forCompany())).toMatchObject({ plan: 'free' });
  });

  it('pagamento confirmado: Pro ativo por um ciclo, com o final do cartão', async () => {
    const { d, g, ctx } = await cenario();
    const sub = await assinou(d, g, ctx, false);
    expect(await d.forCompany(ctx, (r) => r.subscription.forCompany())).toMatchObject({ plan: 'free' });
    const pay = cobrancaNoGateway(sub.id);
    g.cobrancas.set(pay.id, pay);
    expect(await processNotice(aviso({ type: 'PAYMENT_CONFIRMED', chargeId: pay.id }), g, d.billing)).toBe(
      'aplicado',
    );
    const ate = endOfDay(addCycle(hoje, 'mensal'));
    expect(await d.forCompany(ctx, (r) => r.subscription.forCompany())).toMatchObject({
      plan: 'pro',
      status: 'ativa',
      paidUntil: ate,
    });
    expect(await d.forCompany(ctx, (r) => r.subscription.billing())).toMatchObject({
      cycle: 'mensal',
      paymentMethod: 'cartao',
      cardLast4: '4242',
      nextChargeAt: ate,
      gatewaySubscriptionId: sub.id,
    });
  });

  it('não libera o Pro se a API não diz pago, ou se o valor é menor que o preço', async () => {
    const { d, g, ctx } = await cenario();
    const sub = await assinou(d, g, ctx, false);
    const pendente = cobrancaNoGateway(sub.id, { status: 'pendente' });
    const barata = cobrancaNoGateway(sub.id, { amountCents: 100 });
    g.cobrancas.set(pendente.id, pendente);
    g.cobrancas.set(barata.id, barata);
    for (const c of [pendente, barata]) {
      expect(await processNotice(aviso({ type: 'PAYMENT_RECEIVED', chargeId: c.id }), g, d.billing)).toBe(
        'ignorado',
      );
    }
    expect(await d.forCompany(ctx, (r) => r.subscription.forCompany())).toMatchObject({ plan: 'free' });
  });

  it('pagamento de uma assinatura que não é de nenhuma empresa daqui não muda nada', async () => {
    const { d, g } = await cenario();
    const sub = assinaturaNoGateway('chk_de_outra_conta');
    g.assinaturas.set(sub.id, sub);
    const pay = cobrancaNoGateway(sub.id);
    g.cobrancas.set(pay.id, pay);
    expect(await processNotice(aviso({ type: 'PAYMENT_CONFIRMED', chargeId: pay.id }), g, d.billing)).toBe(
      'sem_empresa',
    );
  });

  it('cartão recusado: atrasado, o Pro vale na carência e depois volta ao Grátis', async () => {
    const { d, g, ctx } = await cenario();
    const sub = await assinou(d, g, ctx, true);
    const recusada = cobrancaNoGateway(sub.id, { status: 'pendente', dueDate: addDays(hoje, 14) });
    g.cobrancas.set(recusada.id, recusada);
    expect(
      await processNotice(
        aviso({ type: 'PAYMENT_CREDIT_CARD_CAPTURE_REFUSED', chargeId: recusada.id }),
        g,
        d.billing,
      ),
    ).toBe('aplicado');
    const a = await d.forCompany(ctx, (r) => r.subscription.forCompany());
    expect(a.status).toBe('atrasada');
    expect((await d.forCompany(ctx, (r) => r.subscription.billing())).pendingChargeId).toBe(recusada.id);
    const fimDoTeste = (a.paidUntil as Date).getTime();
    expect(currentPlan(a, new Date(fimDoTeste + 2 * DIA))).toBe('pro');
    expect(currentPlan(a, new Date(fimDoTeste + 3 * DIA + 1000))).toBe('free');
  });

  it('assinatura removida no gateway cancela; aviso de remoção com a assinatura ativa na API não cancela', async () => {
    const { d, g, ctx } = await cenario();
    const sub = await assinou(d, g, ctx, true);
    expect(
      await processNotice(aviso({ type: 'SUBSCRIPTION_DELETED', subscriptionId: sub.id }), g, d.billing),
    ).toBe('aplicado');
    expect((await d.forCompany(ctx, (r) => r.subscription.forCompany())).status).toBe('teste');
    g.assinaturas.set(sub.id, { ...sub, active: false });
    await processNotice(aviso({ type: 'SUBSCRIPTION_DELETED', subscriptionId: sub.id }), g, d.billing);
    expect((await d.forCompany(ctx, (r) => r.subscription.forCompany())).status).toBe('cancelada');
  });

  it('Pix em aberto fica guardado para a tela mostrar o código', async () => {
    const { d, g, ctx } = await cenario();
    const sub = await assinou(d, g, ctx, false, { method: 'pix' });
    const pay = cobrancaNoGateway(sub.id, { method: 'pix', status: 'pendente', cardLast4: null });
    g.cobrancas.set(pay.id, pay);
    await processNotice(aviso({ type: 'PAYMENT_CREATED', chargeId: pay.id }), g, d.billing);
    expect((await d.forCompany(ctx, (r) => r.subscription.billing())).pendingChargeId).toBe(pay.id);
    g.cobrancas.set(pay.id, { ...pay, status: 'paga' });
    await processNotice(aviso({ type: 'PAYMENT_RECEIVED', chargeId: pay.id }), g, d.billing);
    expect(await d.forCompany(ctx, (r) => r.subscription.billing())).toMatchObject({
      pendingChargeId: null,
      paymentMethod: 'pix',
      cardLast4: null,
    });
  });

  it('tipo de aviso que não interessa é aceito e ignorado', async () => {
    const { d, g } = await cenario();
    expect(await processNotice(aviso({ type: 'CHECKOUT_PAID' }), g, d.billing)).toBe('ignorado');
  });

  it('gateway fora do ar sobe o erro, para o webhook pedir reenvio', async () => {
    const { d, g } = await cenario();
    g.foraDoAr = true;
    await expect(
      processNotice(aviso({ type: 'PAYMENT_CONFIRMED', chargeId: 'pay_x' }), g, d.billing),
    ).rejects.toBeInstanceOf(GatewayUnavailable);
  });
});

describe('cancelar o Pro (#79)', () => {
  it('encerra no gateway e o Pro vale até o fim do teste', async () => {
    const { d, g, ctx } = await cenario();
    const sub = await assinou(d, g, ctx, true);
    const ate = await cancelPro(d, ctx, g);
    expect(g.canceladas).toEqual([sub.id]);
    expect(ate).toEqual(endOfDay(addDays(hoje, 14)));
    expect(await d.forCompany(ctx, (r) => r.subscription.forCompany())).toMatchObject({
      status: 'cancelada',
      paidUntil: ate,
    });
  });

  it('gateway fora do ar: nada muda', async () => {
    const { d, g, ctx } = await cenario();
    await assinou(d, g, ctx, true);
    g.foraDoAr = true;
    await expect(cancelPro(d, ctx, g)).rejects.toBeInstanceOf(GatewayUnavailable);
    expect((await d.forCompany(ctx, (r) => r.subscription.forCompany())).status).toBe('teste');
  });

  it('teste com Pix cancela sem passar pelo gateway; Grátis não tem o que cancelar', async () => {
    const { d, g, ctx } = await cenario();
    await expect(cancelPro(d, ctx, g)).rejects.toBeInstanceOf(SubscriptionInOtherStatus);
    await d.forCompany(ctx, (r) => r.subscription.startPixTrial('anual'));
    await cancelPro(d, ctx, g);
    expect(g.canceladas).toEqual([]);
    expect((await d.forCompany(ctx, (r) => r.subscription.forCompany())).status).toBe('cancelada');
  });

  it('quem não é dono não cancela', async () => {
    const a = await cenario();
    const b = await cenario();
    await assinou(a.d, a.g, a.ctx, true);
    const deFora = { companyId: a.ctx.companyId, userId: b.ctx.userId };
    await expect(cancelPro(a.d, deFora, a.g)).rejects.toBeInstanceOf(OnlyOwnerChangesPlan);
    expect(a.g.canceladas).toEqual([]);
  });
});
