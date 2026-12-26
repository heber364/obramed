// Pro billing texts and strips (issue 79): which strip appears on the project
// Home, the Asaas return notice and the texts with date and price.
import { describe, expect, it } from 'vitest';
import type { Subscription } from '@/domain/entities';
import {
  returnNotice,
  planBand,
  trialEndStartingNow,
  trialSummary,
  dateInText,
  payBy,
  cancelScreen,
  priceInText,
  cancelText,
  cardTrialText,
  pixTrialText,
} from '@/domain/rules/plan-notices';

const NOW = new Date('2026-12-18T18:00:00Z');
const DAY = 24 * 60 * 60 * 1000;
const em = (days: number) => new Date(NOW.getTime() + days * DAY);

const free: Subscription = { plan: 'free', status: null, trialEndsAt: null, paidUntil: null };
const trial = (days: number): Subscription => ({
  plan: 'pro',
  status: 'teste',
  trialEndsAt: em(days),
  paidUntil: em(days),
});
const active: Subscription = { plan: 'pro', status: 'ativa', trialEndsAt: null, paidUntil: em(20) };
const card = { cycle: 'mensal' as const, paymentMethod: 'cartao' as const, pendingChargeId: null };
const pix = { cycle: 'anual' as const, paymentMethod: 'pix' as const, pendingChargeId: null };

describe('billing texts', () => {
  it('cycle price as marketing writes it', () => {
    expect(priceInText('mensal')).toBe('R$ 79,90');
    expect(priceInText('anual')).toBe('R$ 799');
    expect(priceInText(null)).toBe('R$ 79,90');
  });

  it('the trial that starts today ends in 14 days, and Pix has 3 days of grace', () => {
    const endValue = trialEndStartingNow(NOW);
    expect(cardTrialText('mensal', endValue)).toContain('R$ 79,90 só acontece em 01/01/2027');
    expect(pixTrialText('anual', endValue)).toContain('Em 01/01/2027');
    expect(pixTrialText('anual', endValue)).toContain('R$ 799');
    expect(payBy(endValue).toISOString()).toBe('2027-01-05T02:59:59.999Z');
  });

  it('cancelling during the trial says it does not charge; on a subscription, until when it holds', () => {
    expect(cancelText(true, em(5)).text).toContain('Você não será cobrado');
    expect(cancelText(false, em(5)).title).toBe('Cancelar a assinatura do Pro?');
  });

  it('the cancel screen checks whether it is still the trial', () => {
    expect(cancelScreen(trial(5), NOW)).toMatchObject({
      onTrial: true,
      title: 'Cancelar o teste do Pro?',
    });
    expect(cancelScreen(trial(-1), NOW).onTrial).toBe(false);
    expect(cancelScreen(active, NOW).text).toContain(`até ${'07/01/2027'}`);
  });
});

describe('project Home strip', () => {
  it('on plain free and on up-to-date Pro, none', () => {
    expect(planBand(free, card, true, NOW)).toBeNull();
    expect(planBand(active, card, true, NOW)).toBeNull();
    expect(planBand(trial(10), card, true, NOW)).toBeNull();
  });

  it('in the last 3 days of the trial, warns according to the payment method', () => {
    expect(planBand(trial(2), card, true, NOW)).toMatchObject({
      type: 'fim-do-teste',
      action: 'ver',
      text: expect.stringContaining('cobramos R$ 79,90 no cartão'),
    });
    expect(planBand(trial(2), pix, true, NOW)?.text).toContain('aparece aqui o Pix de R$ 799');
    const noCard = { cycle: null, paymentMethod: null, pendingChargeId: null };
    // A trial with no card has its own notice at the top of Início (issue 204), not a strip.
    expect(planBand({ ...trial(2), paidUntil: null }, noCard, true, NOW)).toBeNull();
  });

  it('a Pix trial that ended: the Pix is ready to pay', () => {
    expect(planBand(trial(-1), pix, true, NOW)).toMatchObject({ type: 'pix-pronto', action: 'pagar' });
  });

  it('monthly Pix opened by Asaas: ready to pay', () => {
    const withPending = { ...pix, pendingChargeId: 'pay_1' };
    expect(planBand(active, withPending, true, NOW)?.type).toBe('pix-pronto');
  });

  it('declined card: overdue strip with Pay now', () => {
    const late: Subscription = { ...active, status: 'atrasada', paidUntil: em(-1) };
    expect(planBand(late, card, true, NOW)).toMatchObject({ type: 'atrasado', action: 'pagar' });
  });

  it('whoever is not the owner does not see the pay strips', () => {
    expect(planBand(trial(2), card, false, NOW)).toBeNull();
    expect(planBand(trial(-1), pix, false, NOW)).toBeNull();
  });

  it('after the grace, everyone sees that the account went back to free', () => {
    const passed: Subscription = { ...active, status: 'atrasada', paidUntil: em(-5) };
    expect(planBand(passed, card, false, NOW)).toMatchObject({
      type: 'voltou-ao-gratis',
      action: null,
    });
  });

  it('with a cancelled Pro still valid, none', () => {
    const cancelled: Subscription = { ...active, status: 'cancelada' };
    expect(planBand(cancelled, card, true, NOW)).toBeNull();
  });
});

describe('Asaas return notice', () => {
  it('left without registering the card: stays on free, with Try again', () => {
    expect(returnNotice('sem-concluir', free, card, NOW)).toMatchObject({
      tone: 'alerta',
      tryAgain: true,
    });
  });

  it('left without paying while on Pro: nothing changed', () => {
    expect(returnNotice('sem-concluir', trial(-1), pix, NOW)).toMatchObject({
      tone: 'alerta',
      tryAgain: false,
    });
  });

  it('trial started', () => {
    expect(returnNotice('teste', trial(14), card, NOW).text).toContain('o teste do Pro começou');
    const saved = { ...card, nextChargeAt: new Date('2026-12-31T12:00:00Z') };
    expect(returnNotice('feito', trial(14), saved, NOW).text).toContain('Cartão salvo');
    expect(returnNotice('feito', trial(14), card, NOW)).toMatchObject({ tone: 'sucesso' });
    expect(returnNotice('feito', trial(14), card, NOW).text).not.toContain('Cartão salvo');
    expect(returnNotice('teste', trial(14), pix, NOW).tone).toBe('sucesso');
  });

  it('Pro active, on Pix and card', () => {
    expect(returnNotice('feito', active, pix, NOW).text).toContain('Pagamento recebido');
    expect(returnNotice('feito', active, card, NOW).text).toContain('próxima cobrança de R$ 79,90');
  });

  it('the Asaas notice has not arrived yet', () => {
    expect(returnNotice('feito', free, card, NOW).text).toContain('Assim que ele confirmar');
  });
});

describe('trial summary without card', () => {
  it('ends on day 14 and warns on days 10 and 13, in the São Paulo day', () => {
    const summary = trialSummary(NOW);
    expect(dateInText(summary.endsAt)).toBe('31/12/2026');
    expect(summary.firstReminder).toBe('27/12');
    expect(summary.secondReminder).toBe('30/12');
  });

  it('late at night in São Paulo still counts that day', () => {
    const summary = trialSummary(new Date('2026-12-19T01:30:00Z'));
    expect(dateInText(summary.endsAt)).toBe('31/12/2026');
    expect(summary.firstReminder).toBe('27/12');
  });
});
