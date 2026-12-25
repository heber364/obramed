import { describe, expect, it } from 'vitest';
import type { Subscription } from '@/domain/entities';
import { myPlan, myPlanStatus } from '@/domain/rules/my-plan';

// 18/12/2026 às 15h em São Paulo (18h UTC).
const AGORA = new Date('2026-12-18T18:00:00Z');
const MB = 1024 * 1024;

const gratis: Subscription = { plan: 'free', status: null, trialEndsAt: null, paidUntil: null };
const uso = { activeProjects: 2, usedSpace: 120 * MB };

function teste(fimUtc: string): Subscription {
  return { plan: 'pro', status: 'teste', trialEndsAt: new Date(fimUtc), paidUntil: null };
}

function pago(situacao: Subscription['status'], pagoAteUtc: string): Subscription {
  return { plan: 'pro', status: situacao, trialEndsAt: null, paidUntil: new Date(pagoAteUtc) };
}

describe('meuPlano: frase e botão de cada situação', () => {
  it('grátis sem teste usado convida a testar', () => {
    const p = myPlan(gratis, uso, 'dono', AGORA);
    expect(p.status).toBe('gratis');
    expect(p.badge).toBeNull();
    expect(p.sentence).toBe('Você está no plano grátis.');
    expect(p.button).toEqual({ action: 'testar', label: 'Testar o Pro por 14 dias', danger: false });
  });

  it('grátis com o teste já usado convida a assinar', () => {
    const vencido = { ...teste('2026-12-01T12:00:00Z') };
    const p = myPlan(vencido, uso, 'dono', AGORA);
    expect(p.status).toBe('gratis');
    expect(p.button).toEqual({ action: 'assinar', label: 'Assinar o Pro', danger: false });
  });

  it('teste conta os dias no calendário de São Paulo', () => {
    // 21/12 à 1h em São Paulo: 3 dias de calendário, mesmo com menos de 72h.
    const p = myPlan(teste('2026-12-21T04:00:00Z'), uso, 'dono', AGORA);
    expect(p.status).toBe('teste');
    expect(p.badge).toBe('Em teste');
    expect(p.sentence).toBe('Teste do Pro: faltam 3 dias. A primeira cobrança de R$ 79,90 é em 21/12/2026.');
    expect(p.button).toEqual({ action: 'cancelar-teste', label: 'Cancelar o teste', danger: true });
  });

  it('teste com 1 dia fala no singular', () => {
    expect(myPlan(teste('2026-12-19T20:00:00Z'), uso, 'dono', AGORA).sentence).toMatch(
      /^Teste do Pro: falta 1 dia\./,
    );
  });

  it('no último dia, o teste termina hoje', () => {
    // 23h30 em São Paulo: ainda é 18/12 lá, já é 19/12 em UTC.
    const p = myPlan(teste('2026-12-19T02:30:00Z'), uso, 'dono', AGORA);
    expect(p.sentence).toBe('O teste do Pro termina hoje. A primeira cobrança de R$ 79,90 é em 18/12/2026.');
  });

  it('Pro ativo mostra a próxima cobrança', () => {
    const p = myPlan(pago('ativa', '2027-01-18T12:00:00Z'), uso, 'dono', AGORA);
    expect(p.status).toBe('pro');
    expect(p.badge).toBe('Pro');
    expect(p.sentence).toBe('Você está no Pro. Próxima cobrança de R$ 79,90 em 18/01/2027.');
    expect(p.button).toEqual({ action: 'cancelar', label: 'Cancelar assinatura', danger: true });
  });

  it('atraso dá a data limite com a carência de 3 dias', () => {
    const p = myPlan(pago('atrasada', '2026-12-17T12:00:00Z'), uso, 'dono', AGORA);
    expect(p.status).toBe('atrasado');
    expect(p.badge).toBe('Atrasado');
    expect(p.sentence).toBe(
      'Não conseguimos receber o pagamento do Pro. Pague até 20/12/2026 para continuar no Pro.',
    );
    expect(p.button).toEqual({ action: 'pagar', label: 'Pagar agora', danger: false });
  });

  it('pagamento vencido sem aviso da cobrança já conta como atraso', () => {
    expect(myPlanStatus(pago('ativa', '2026-12-17T12:00:00Z'), AGORA)).toBe('atrasado');
  });

  it('atraso além da carência volta para o grátis', () => {
    expect(myPlanStatus(pago('atrasada', '2026-12-10T12:00:00Z'), AGORA)).toBe('gratis');
  });

  it('cancelado ainda no período pago diz até quando vale', () => {
    const p = myPlan(pago('cancelada', '2027-01-05T12:00:00Z'), uso, 'dono', AGORA);
    expect(p.status).toBe('cancelado');
    expect(p.badge).toBe('Cancelado');
    expect(p.sentence).toBe(
      'Você cancelou o Pro. Ele vale até 05/01/2027 e depois sua conta volta para o grátis.',
    );
    expect(p.button).toEqual({ action: 'voltar', label: 'Voltar a assinar', danger: false });
  });

  it('admin e membro não recebem botão', () => {
    expect(myPlan(gratis, uso, 'admin', AGORA).button).toBeNull();
    expect(myPlan(pago('ativa', '2027-01-18T12:00:00Z'), uso, 'membro', AGORA).button).toBeNull();
    expect(myPlan(gratis, uso, undefined, AGORA).button).toBeNull();
  });
});

describe('meuPlano: uso', () => {
  it('no grátis mostra os limites', () => {
    expect(myPlan(gratis, uso, 'dono', AGORA).usage).toEqual([
      { label: 'Obras ativas', value: '2 de 3' },
      { label: 'Fotos', value: 'até 30 por obra' },
      { label: 'Espaço de fotos da conta', value: '120 MB de 500 MB' },
    ]);
  });

  it('no Pro, obras e fotos sem limite; o espaço é o mesmo', () => {
    const p = myPlan(
      teste('2027-01-01T12:00:00Z'),
      { activeProjects: 4, usedSpace: 120 * MB },
      'dono',
      AGORA,
    );
    expect(p.usage).toEqual([
      { label: 'Obras ativas', value: '4, sem limite' },
      { label: 'Fotos', value: 'sem limite por obra' },
      { label: 'Espaço de fotos da conta', value: '120 MB de 500 MB' },
    ]);
    expect(p.usedSpacePercent).toBe(24);
  });

  it('pouco espaço usado não aparece como 0 MB, e a barra não passa de 100', () => {
    expect(myPlan(gratis, { activeProjects: 0, usedSpace: 300_000 }, 'dono', AGORA).usage[2]?.value).toBe(
      'menos de 1 MB de 500 MB',
    );
    expect(myPlan(gratis, { activeProjects: 0, usedSpace: 0 }, 'dono', AGORA).usage[2]?.value).toBe(
      '0 MB de 500 MB',
    );
    expect(myPlan(gratis, { activeProjects: 0, usedSpace: 600 * MB }, 'dono', AGORA).usedSpacePercent).toBe(
      100,
    );
  });
});
