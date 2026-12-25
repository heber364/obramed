// Textos e faixas da cobrança do Pro (#79): qual faixa aparece no Início da
// obra, o aviso da volta do Asaas e os textos com data e preço.
import { describe, expect, it } from 'vitest';
import type { Subscription } from '@/domain/entities';
import {
  returnNotice,
  planBand,
  trialEndStartingNow,
  payBy,
  cancelScreen,
  priceInText,
  cancelText,
  cardTrialText,
  pixTrialText,
} from '@/domain/rules/plan-notices';

const AGORA = new Date('2026-12-18T18:00:00Z');
const DIA = 24 * 60 * 60 * 1000;
const em = (dias: number) => new Date(AGORA.getTime() + dias * DIA);

const gratis: Subscription = { plan: 'free', status: null, trialEndsAt: null, paidUntil: null };
const teste = (dias: number): Subscription => ({
  plan: 'pro',
  status: 'teste',
  trialEndsAt: em(dias),
  paidUntil: em(dias),
});
const ativa: Subscription = { plan: 'pro', status: 'ativa', trialEndsAt: null, paidUntil: em(20) };
const cartao = { cycle: 'mensal' as const, paymentMethod: 'cartao' as const, pendingChargeId: null };
const pix = { cycle: 'anual' as const, paymentMethod: 'pix' as const, pendingChargeId: null };

describe('textos da cobrança', () => {
  it('preço do ciclo como o marketing escreve', () => {
    expect(priceInText('mensal')).toBe('R$ 79,90');
    expect(priceInText('anual')).toBe('R$ 799');
    expect(priceInText(null)).toBe('R$ 79,90');
  });

  it('o teste que começa hoje acaba em 14 dias, e o Pix tem 3 dias de carência', () => {
    const fim = trialEndStartingNow(AGORA);
    expect(cardTrialText('mensal', fim)).toContain('R$ 79,90 só acontece em 01/01/2027');
    expect(pixTrialText('anual', fim)).toContain('Em 01/01/2027');
    expect(pixTrialText('anual', fim)).toContain('R$ 799');
    expect(payBy(fim).toISOString()).toBe('2027-01-05T02:59:59.999Z');
  });

  it('cancelar no teste diz que não cobra; na assinatura, até quando vale', () => {
    expect(cancelText(true, em(5)).text).toContain('Você não será cobrado');
    expect(cancelText(false, em(5)).title).toBe('Cancelar a assinatura do Pro?');
  });

  it('a tela de cancelar vê se ainda é o teste', () => {
    expect(cancelScreen(teste(5), AGORA)).toMatchObject({
      onTrial: true,
      title: 'Cancelar o teste do Pro?',
    });
    expect(cancelScreen(teste(-1), AGORA).onTrial).toBe(false);
    expect(cancelScreen(ativa, AGORA).text).toContain(`até ${'07/01/2027'}`);
  });
});

describe('faixa do Início da obra', () => {
  it('no grátis de sempre e no Pro em dia, nenhuma', () => {
    expect(planBand(gratis, cartao, true, AGORA)).toBeNull();
    expect(planBand(ativa, cartao, true, AGORA)).toBeNull();
    expect(planBand(teste(10), cartao, true, AGORA)).toBeNull();
  });

  it('nos 3 últimos dias do teste, avisa conforme a forma de pagamento', () => {
    expect(planBand(teste(2), cartao, true, AGORA)).toMatchObject({
      type: 'fim-do-teste',
      action: 'ver',
      text: expect.stringContaining('cobramos R$ 79,90 no cartão'),
    });
    expect(planBand(teste(2), pix, true, AGORA)?.text).toContain('aparece aqui o Pix de R$ 799');
  });

  it('teste com Pix que acabou: o Pix está pronto para pagar', () => {
    expect(planBand(teste(-1), pix, true, AGORA)).toMatchObject({ type: 'pix-pronto', action: 'pagar' });
  });

  it('Pix do mês aberto pelo Asaas: pronto para pagar', () => {
    const comPendente = { ...pix, pendingChargeId: 'pay_1' };
    expect(planBand(ativa, comPendente, true, AGORA)?.type).toBe('pix-pronto');
  });

  it('cartão recusado: faixa de atraso com Pagar agora', () => {
    const atrasada: Subscription = { ...ativa, status: 'atrasada', paidUntil: em(-1) };
    expect(planBand(atrasada, cartao, true, AGORA)).toMatchObject({ type: 'atrasado', action: 'pagar' });
  });

  it('quem não é dono não vê as faixas de pagar', () => {
    expect(planBand(teste(2), cartao, false, AGORA)).toBeNull();
    expect(planBand(teste(-1), pix, false, AGORA)).toBeNull();
  });

  it('depois da carência, todos veem que a conta voltou para o grátis', () => {
    const passou: Subscription = { ...ativa, status: 'atrasada', paidUntil: em(-5) };
    expect(planBand(passou, cartao, false, AGORA)).toMatchObject({
      type: 'voltou-ao-gratis',
      action: null,
    });
  });

  it('com o Pro cancelado ainda valendo, nenhuma', () => {
    const cancelada: Subscription = { ...ativa, status: 'cancelada' };
    expect(planBand(cancelada, cartao, true, AGORA)).toBeNull();
  });
});

describe('aviso da volta do Asaas', () => {
  it('saiu sem cadastrar o cartão: continua no grátis, com Tentar de novo', () => {
    expect(returnNotice('sem-concluir', gratis, cartao, AGORA)).toMatchObject({
      tone: 'alerta',
      tryAgain: true,
    });
  });

  it('saiu sem pagar estando no Pro: nada mudou', () => {
    expect(returnNotice('sem-concluir', teste(-1), pix, AGORA)).toMatchObject({
      tone: 'alerta',
      tryAgain: false,
    });
  });

  it('teste começou', () => {
    expect(returnNotice('feito', teste(14), cartao, AGORA).text).toContain('o teste do Pro começou');
    expect(returnNotice('teste-pix', teste(14), pix, AGORA).tone).toBe('sucesso');
  });

  it('Pro ativo, no Pix e no cartão', () => {
    expect(returnNotice('feito', ativa, pix, AGORA).text).toContain('Pagamento recebido');
    expect(returnNotice('feito', ativa, cartao, AGORA).text).toContain('próxima cobrança de R$ 79,90');
  });

  it('o aviso do Asaas ainda não chegou', () => {
    expect(returnNotice('feito', gratis, cartao, AGORA).text).toContain('Assim que ele confirmar');
  });
});
