import { randomUUID } from 'node:crypto';
import { execSync } from 'node:child_process';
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
  canOpenCheckout,
  payNowTarget,
  firstChargeDate,
  isTrialRunning,
  trialEndsAt,
  type GatewayNotice,
} from '@/domain/rules/billing';
import {
  SubscriptionInOtherStatus,
  currentPlan,
  OnlyOwnerChangesPlan,
  TrialAlreadyUsed,
} from '@/domain/rules/plans';
import { todayInSaoPaulo } from '@/lib/dates';
import { createMemoryData } from '@/infra/memory/memory-data';
import { createMemoryGateway, type MemoryGateway } from '@/infra/memory/memory-gateway';

const ORIGIN = 'https://obramed.teste';
const DAY = 24 * 60 * 60 * 1000;
const todayValue = todayInSaoPaulo();
const NOW_FOR_RULES = new Date('2026-12-18T15:00:00Z');

async function scenario() {
  const d = createMemoryData();
  const g = createMemoryGateway();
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

const notice = (a: Partial<GatewayNotice>): GatewayNotice => ({
  id: `evt_${randomUUID()}`,
  type: 'PAYMENT_CONFIRMED',
  chargeId: null,
  subscriptionId: null,
  ...a,
});

function subscriptionAtGateway(
  checkoutId: string,
  a: Partial<GatewaySubscription> = {},
): GatewaySubscription {
  return {
    id: `sub_${randomUUID().slice(0, 8)}`,
    customerId: 'cus_teste',
    checkoutId,
    cycle: 'mensal',
    amountCents: PRO_PRICES.mensal,
    method: 'cartao',
    createdOn: todayValue,
    nextChargeDate: todayValue,
    active: true,
    ...a,
  };
}

function billingAtGateway(subscriptionId: string, c: Partial<GatewayCharge> = {}): GatewayCharge {
  return {
    id: `pay_${randomUUID().slice(0, 8)}`,
    subscriptionId: subscriptionId,
    checkoutId: null,
    customerId: 'cus_teste',
    amountCents: PRO_PRICES.mensal,
    method: 'cartao',
    status: 'paga',
    dueDate: todayValue,
    cardLast4: '4242',
    invoiceUrl: null,
    removed: false,
    ...c,
  };
}

/** Opens the checkout and puts the subscription the person made there in the gateway. */
async function subscribed(
  d: Data,
  g: MemoryGateway,
  ctx: CompanyContext,
  withTrial: boolean,
  a: Partial<GatewaySubscription> = {},
) {
  // withTrial: the person is in the new Pro trial (issue 201) and chooses how to continue; the first
  // charge is day 15 (issue 203). Without it, the first charge is today.
  if (withTrial) await d.forCompany(ctx, (r) => r.subscription.startTrial());
  await openCheckout(d, ctx, g, { cycle: a.cycle ?? 'mensal', withTrial: false, origin: ORIGIN });
  const checkoutId = [...g.checkouts.keys()].at(-1) as string;
  const sub = subscriptionAtGateway(checkoutId, {
    nextChargeDate: withTrial ? addDays(todayValue, 14) : todayValue,
    ...a,
  });
  g.subscriptions.set(sub.id, sub);
  expect(
    await processNotice(notice({ type: 'SUBSCRIPTION_CREATED', subscriptionId: sub.id }), g, d.billing),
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
  const now = new Date('2026-12-18T15:00:00Z');

  it('com teste: só cartão, primeira cobrança no fim dos 14 dias', () => {
    const p = checkoutRequest('mensal', true, ORIGIN, now);
    expect(p).toMatchObject({
      methods: ['cartao'],
      firstChargeDate: '2027-01-01',
      amountCents: 7990,
      cycle: 'mensal',
    });
    expect(p.returnUrls.success).toBe('https://obramed.teste/plano/retorno?pagamento=feito');
  });

  it('sem teste: só cartão (o Asaas recusa Pix na recorrência), cobrança hoje; anual R$ 799', () => {
    expect(checkoutRequest('anual', false, ORIGIN, now)).toMatchObject({
      methods: ['cartao'],
      firstChargeDate: '2026-12-18',
      amountCents: 79900,
    });
  });

  it('só devolve a pessoa para https (ou localhost em desenvolvimento)', () => {
    expect(() => checkoutRequest('mensal', false, 'http://obramed.teste', now)).toThrow();
    expect(checkoutRequest('mensal', false, 'http://localhost:3000/x', now).returnUrls.cancelled).toBe(
      'http://localhost:3000/plano/retorno?pagamento=cancelado',
    );
  });
});

describe('abrir o checkout (#79)', () => {
  it('guarda o checkout e devolve o link do gateway, sem mudar o plano', async () => {
    const { d, g, ctx } = await scenario();
    const link = await openCheckout(d, ctx, g, { cycle: 'mensal', withTrial: true, origin: ORIGIN });
    expect(link).toMatch(/^https:\/\/sandbox\.asaas\.com\//);
    expect(g.checkouts.size).toBe(1);
    expect(await d.forCompany(ctx, (r) => r.subscription.forCompany())).toMatchObject({ plan: 'free' });
    expect(await d.forCompany(ctx, (r) => r.subscription.billing())).toMatchObject({ gateway: 'asaas' });
  });

  it('quem não é dono nem chega ao gateway', async () => {
    const a = await scenario();
    const b = await scenario();
    const outside = { companyId: a.ctx.companyId, userId: b.ctx.userId };
    await expect(
      openCheckout(a.d, outside, a.g, { cycle: 'mensal', withTrial: false, origin: ORIGIN }),
    ).rejects.toBeInstanceOf(OnlyOwnerChangesPlan);
    expect(a.g.checkouts.size).toBe(0);
  });

  it('o teste é uma vez só, e quem já está no Pro não abre outra assinatura', async () => {
    const { d, g, ctx } = await scenario();
    await subscribed(d, g, ctx, true);
    await expect(
      openCheckout(d, ctx, g, { cycle: 'mensal', withTrial: true, origin: ORIGIN }),
    ).rejects.toBeInstanceOf(TrialAlreadyUsed);
    await expect(
      openCheckout(d, ctx, g, { cycle: 'anual', withTrial: false, origin: ORIGIN }),
    ).rejects.toBeInstanceOf(SubscriptionInOtherStatus);
    expect(g.checkouts.size).toBe(1);
  });

  it('trial on Pix: the payment at the end of the trial opens a card-only checkout', async () => {
    const { d, g, ctx } = await scenario();
    await d.forCompany(ctx, (r) => r.subscription.startPixTrial('mensal'));
    await openCheckout(d, ctx, g, { cycle: 'mensal', withTrial: false, origin: ORIGIN });
    expect([...g.checkouts.values()][0]?.methods).toEqual(['cartao']);
  });

  it('new trial: first charge on day 15; with no trial running it is today', async () => {
    const { d, g, ctx } = await scenario();
    await openCheckout(d, ctx, g, { cycle: 'mensal', withTrial: false, origin: ORIGIN });
    expect([...g.checkouts.values()].at(-1)?.firstChargeDate).toBe(todayValue);
    await d.forCompany(ctx, (r) => r.subscription.startTrial());
    await openCheckout(d, ctx, g, { cycle: 'anual', withTrial: false, origin: ORIGIN });
    expect([...g.checkouts.values()].at(-1)).toMatchObject({
      firstChargeDate: addDays(todayValue, 14),
      methods: ['cartao'],
      amountCents: 79900,
    });
  });

  it('an expired trial is not a running trial, so the first charge is today', () => {
    const expired = {
      plan: 'pro',
      status: 'teste',
      trialEndsAt: new Date(NOW_FOR_RULES.getTime() - DAY),
      paidUntil: null,
    } as const;
    expect(isTrialRunning(expired, NOW_FOR_RULES)).toBe(false);
    expect(firstChargeDate(expired, NOW_FOR_RULES)).toBe(todayInSaoPaulo(NOW_FOR_RULES));
  });

  it('new trial: checkout opens only when there is no live gateway subscription', () => {
    const inTrial = {
      plan: 'pro',
      status: 'teste',
      trialEndsAt: new Date(NOW_FOR_RULES.getTime() + 5 * DAY),
      paidUntil: null,
    } as const;
    const none = { paymentMethod: null, gatewaySubscriptionId: null };
    expect(canOpenCheckout(inTrial, none, NOW_FOR_RULES)).toBe(true);
    expect(
      canOpenCheckout(inTrial, { paymentMethod: 'cartao', gatewaySubscriptionId: 'sub_1' }, NOW_FOR_RULES),
    ).toBe(false);
    const free = { plan: 'free', status: null, trialEndsAt: null, paidUntil: null } as const;
    expect(canOpenCheckout(free, none, NOW_FOR_RULES)).toBe(true);
  });
});

describe('firstChargeDate (issue 203)', () => {
  const at = (iso: string) => new Date(iso);
  const trialUntil = (iso: string) =>
    ({ plan: 'pro', status: 'teste', trialEndsAt: at(iso), paidUntil: null }) as const;
  const free = { plan: 'free', status: null, trialEndsAt: null, paidUntil: null } as const;

  it('during the trial it is the day after the end (day 15), on day 10, day 14 and the last minute', () => {
    const end = '2027-01-01T02:59:59.999Z'; // end of day 14: 31/12 in São Paulo
    expect(firstChargeDate(trialUntil(end), at('2026-12-27T15:00:00Z'))).toBe('2027-01-01'); // day 10
    expect(firstChargeDate(trialUntil(end), at('2026-12-31T15:00:00Z'))).toBe('2027-01-01'); // day 14
    expect(firstChargeDate(trialUntil(end), at('2027-01-01T02:59:00Z'))).toBe('2027-01-01'); // 23:59
  });

  it('after the trial, or with no trial, it is today', () => {
    const end = '2027-01-01T02:59:59.999Z';
    expect(firstChargeDate(trialUntil(end), at('2027-01-01T03:00:00Z'))).toBe('2027-01-01'); // already day 15
    expect(firstChargeDate(free, at('2026-12-18T15:00:00Z'))).toBe('2026-12-18');
  });
});

describe('avisos do webhook (#79)', () => {
  it('assinatura criada no teste: o teste não muda (fim do dia 14), o Pro vale até lá; o mesmo aviso de novo não muda nada', async () => {
    const { d, g, ctx } = await scenario();
    const sub = await subscribed(d, g, ctx, true);
    const endValue = trialEndsAt(new Date());
    expect(await d.forCompany(ctx, (r) => r.subscription.forCompany())).toEqual({
      plan: 'pro',
      status: 'teste',
      trialEndsAt: endValue,
      paidUntil: endValue,
    });
    const repeated = notice({ type: 'SUBSCRIPTION_CREATED', subscriptionId: sub.id });
    expect(await processNotice(repeated, g, d.billing)).toBe('aplicado');
    expect(await processNotice(repeated, g, d.billing)).toBe('repetido');
  });

  it('aviso falso com o token certo e cobrança que não existe não libera nada', async () => {
    const { d, g, ctx } = await scenario();
    await openCheckout(d, ctx, g, { cycle: 'mensal', withTrial: false, origin: ORIGIN });
    expect(
      await processNotice(notice({ type: 'PAYMENT_CONFIRMED', chargeId: 'pay_nao_existe' }), g, d.billing),
    ).toBe('ignorado');
    expect(
      await processNotice(
        notice({ type: 'SUBSCRIPTION_CREATED', subscriptionId: 'sub_nao_existe' }),
        g,
        d.billing,
      ),
    ).toBe('ignorado');
    expect(await d.forCompany(ctx, (r) => r.subscription.forCompany())).toMatchObject({ plan: 'free' });
  });

  it('pagamento confirmado: Pro ativo por um ciclo, com o final do cartão', async () => {
    const { d, g, ctx } = await scenario();
    const sub = await subscribed(d, g, ctx, false);
    expect(await d.forCompany(ctx, (r) => r.subscription.forCompany())).toMatchObject({ plan: 'free' });
    const pay = billingAtGateway(sub.id);
    g.charges.set(pay.id, pay);
    expect(await processNotice(notice({ type: 'PAYMENT_CONFIRMED', chargeId: pay.id }), g, d.billing)).toBe(
      'aplicado',
    );
    const to = endOfDay(addCycle(todayValue, 'mensal'));
    expect(await d.forCompany(ctx, (r) => r.subscription.forCompany())).toMatchObject({
      plan: 'pro',
      status: 'ativa',
      paidUntil: to,
    });
    expect(await d.forCompany(ctx, (r) => r.subscription.billing())).toMatchObject({
      cycle: 'mensal',
      paymentMethod: 'cartao',
      cardLast4: '4242',
      nextChargeAt: to,
      gatewaySubscriptionId: sub.id,
    });
  });

  it('não libera o Pro se a API não diz pago, ou se o valor é menor que o preço', async () => {
    const { d, g, ctx } = await scenario();
    const sub = await subscribed(d, g, ctx, false);
    const pending = billingAtGateway(sub.id, { status: 'pendente' });
    const cheap = billingAtGateway(sub.id, { amountCents: 100 });
    g.charges.set(pending.id, pending);
    g.charges.set(cheap.id, cheap);
    for (const c of [pending, cheap]) {
      expect(await processNotice(notice({ type: 'PAYMENT_RECEIVED', chargeId: c.id }), g, d.billing)).toBe(
        'ignorado',
      );
    }
    expect(await d.forCompany(ctx, (r) => r.subscription.forCompany())).toMatchObject({ plan: 'free' });
  });

  it('pagamento de uma assinatura que não é de nenhuma empresa daqui não muda nada', async () => {
    const { d, g } = await scenario();
    const sub = subscriptionAtGateway('chk_de_outra_conta');
    g.subscriptions.set(sub.id, sub);
    const pay = billingAtGateway(sub.id);
    g.charges.set(pay.id, pay);
    expect(await processNotice(notice({ type: 'PAYMENT_CONFIRMED', chargeId: pay.id }), g, d.billing)).toBe(
      'sem_empresa',
    );
  });

  it('cartão recusado: atrasado, o Pro vale na carência e depois volta ao Grátis', async () => {
    const { d, g, ctx } = await scenario();
    const sub = await subscribed(d, g, ctx, true);
    const refused = billingAtGateway(sub.id, { status: 'pendente', dueDate: addDays(todayValue, 14) });
    g.charges.set(refused.id, refused);
    expect(
      await processNotice(
        notice({ type: 'PAYMENT_CREDIT_CARD_CAPTURE_REFUSED', chargeId: refused.id }),
        g,
        d.billing,
      ),
    ).toBe('aplicado');
    const a = await d.forCompany(ctx, (r) => r.subscription.forCompany());
    expect(a.status).toBe('atrasada');
    expect((await d.forCompany(ctx, (r) => r.subscription.billing())).pendingChargeId).toBe(refused.id);
    const trialEnd = (a.paidUntil as Date).getTime();
    expect(currentPlan(a, new Date(trialEnd + 2 * DAY))).toBe('pro');
    expect(currentPlan(a, new Date(trialEnd + 3 * DAY + 1000))).toBe('free');
  });

  it('a subscription removed at the gateway cancels; a removal notice with the subscription active in the API does not cancel', async () => {
    const { d, g, ctx } = await scenario();
    const sub = await subscribed(d, g, ctx, true);
    expect(
      await processNotice(notice({ type: 'SUBSCRIPTION_DELETED', subscriptionId: sub.id }), g, d.billing),
    ).toBe('aplicado');
    expect((await d.forCompany(ctx, (r) => r.subscription.forCompany())).status).toBe('teste');
    g.subscriptions.set(sub.id, { ...sub, active: false });
    await processNotice(notice({ type: 'SUBSCRIPTION_DELETED', subscriptionId: sub.id }), g, d.billing);
    expect((await d.forCompany(ctx, (r) => r.subscription.forCompany())).status).toBe('cancelada');
  });

  it('an open Pix is stored for the screen to show the code', async () => {
    const { d, g, ctx } = await scenario();
    const sub = await subscribed(d, g, ctx, false, { method: 'pix' });
    const pay = billingAtGateway(sub.id, { method: 'pix', status: 'pendente', cardLast4: null });
    g.charges.set(pay.id, pay);
    await processNotice(notice({ type: 'PAYMENT_CREATED', chargeId: pay.id }), g, d.billing);
    expect((await d.forCompany(ctx, (r) => r.subscription.billing())).pendingChargeId).toBe(pay.id);
    g.charges.set(pay.id, { ...pay, status: 'paga' });
    await processNotice(notice({ type: 'PAYMENT_RECEIVED', chargeId: pay.id }), g, d.billing);
    expect(await d.forCompany(ctx, (r) => r.subscription.billing())).toMatchObject({
      pendingChargeId: null,
      paymentMethod: 'pix',
      cardLast4: null,
    });
  });

  it('a notice type that does not matter is accepted and ignored', async () => {
    const { d, g } = await scenario();
    expect(await processNotice(notice({ type: 'CHECKOUT_PAID' }), g, d.billing)).toBe('ignorado');
  });

  it('a gateway down raises the error, for the webhook to ask for a resend', async () => {
    const { d, g } = await scenario();
    g.down = true;
    await expect(
      processNotice(notice({ type: 'PAYMENT_CONFIRMED', chargeId: 'pay_x' }), g, d.billing),
    ).rejects.toBeInstanceOf(GatewayUnavailable);
  });
});

describe('cancel Pro (issue 79)', () => {
  it('ends at the gateway and Pro holds until the end of the trial', async () => {
    const { d, g, ctx } = await scenario();
    const sub = await subscribed(d, g, ctx, true);
    const to = await cancelPro(d, ctx, g);
    expect(g.canceled).toEqual([sub.id]);
    expect(to).toEqual(trialEndsAt(new Date()));
    expect(await d.forCompany(ctx, (r) => r.subscription.forCompany())).toMatchObject({
      status: 'cancelada',
      paidUntil: to,
    });
  });

  it('gateway down: nothing changes', async () => {
    const { d, g, ctx } = await scenario();
    await subscribed(d, g, ctx, true);
    g.down = true;
    await expect(cancelPro(d, ctx, g)).rejects.toBeInstanceOf(GatewayUnavailable);
    expect((await d.forCompany(ctx, (r) => r.subscription.forCompany())).status).toBe('teste');
  });

  it('a Pix trial cancels without going through the gateway; Free has nothing to cancel', async () => {
    const { d, g, ctx } = await scenario();
    await expect(cancelPro(d, ctx, g)).rejects.toBeInstanceOf(SubscriptionInOtherStatus);
    await d.forCompany(ctx, (r) => r.subscription.startPixTrial('anual'));
    await cancelPro(d, ctx, g);
    expect(g.canceled).toEqual([]);
    expect((await d.forCompany(ctx, (r) => r.subscription.forCompany())).status).toBe('cancelada');
  });

  it('whoever is not the owner does not cancel', async () => {
    const a = await scenario();
    const b = await scenario();
    await subscribed(a.d, a.g, a.ctx, true);
    const outside = { companyId: a.ctx.companyId, userId: b.ctx.userId };
    await expect(cancelPro(a.d, outside, a.g)).rejects.toBeInstanceOf(OnlyOwnerChangesPlan);
    expect(a.g.canceled).toEqual([]);
  });
});

describe('trialEndsAt (issue 201)', () => {
  // São Paulo is UTC-3 all year (no DST since 2019).
  it('day 1 is today: the trial ends at the end of day 14, São Paulo', () => {
    const end = trialEndsAt(new Date('2026-03-10T15:00:00Z')); // 12:00 in SP
    expect(end.toISOString()).toBe('2026-03-24T02:59:59.999Z'); // 23:59:59.999 of 23/03 in SP
  });

  it('23:30 and 00:30 in São Paulo fall on different days', () => {
    const late = trialEndsAt(new Date('2026-03-11T02:30:00Z')); // 23:30 of 10/03 in SP
    const early = trialEndsAt(new Date('2026-03-10T03:30:00Z')); // 00:30 of 10/03 in SP
    expect(late.toISOString()).toBe('2026-03-24T02:59:59.999Z');
    expect(early.toISOString()).toBe('2026-03-24T02:59:59.999Z');
    const next = trialEndsAt(new Date('2026-03-11T03:30:00Z')); // 00:30 of 11/03 in SP
    expect(next.toISOString()).toBe('2026-03-25T02:59:59.999Z');
  });
});

describe('payNowTarget (issue 205)', () => {
  const link = 'https://sandbox.asaas.com/i/pay1';
  it('opens the Asaas page of an open charge, Pix or card', () => {
    expect(payNowTarget({ status: 'pendente', removed: false, invoiceUrl: link })).toBe(link);
    expect(payNowTarget({ status: 'atrasada', removed: false, invoiceUrl: link })).toBe(link);
  });

  it('goes to "Continuar no Pro" with no link, no open charge or no charge', () => {
    const next = '/plano/continuar';
    expect(payNowTarget({ status: 'pendente', removed: false, invoiceUrl: null })).toBe(next);
    expect(payNowTarget({ status: 'paga', removed: false, invoiceUrl: link })).toBe(next);
    expect(payNowTarget({ status: 'pendente', removed: true, invoiceUrl: link })).toBe(next);
    expect(payNowTarget(null)).toBe(next);
  });
});

describe('no in-app Pix QR code (issue 205)', () => {
  it('nothing in src/ calls the pixQrCode endpoint', () => {
    const hits = execSync("grep -rIl 'pixQrCode' src || true", { encoding: 'utf8' });
    expect(hits.trim()).toBe('');
  });
});
