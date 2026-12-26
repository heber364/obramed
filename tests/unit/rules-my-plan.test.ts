import { describe, expect, it } from 'vitest';
import type { Subscription } from '@/domain/entities';
import { myPlan, myPlanStatus } from '@/domain/rules/my-plan';

// 18/12/2026 at 3 pm in São Paulo (6 pm UTC).
const NOW = new Date('2026-12-18T18:00:00Z');
const MB = 1024 * 1024;

const free: Subscription = { plan: 'free', status: null, trialEndsAt: null, paidUntil: null };
const usage = { activeProjects: 2, usedSpace: 120 * MB };

function trial(endUtc: string): Subscription {
  return { plan: 'pro', status: 'teste', trialEndsAt: new Date(endUtc), paidUntil: null };
}

function paid(status: Subscription['status'], paidUntilUtc: string): Subscription {
  return { plan: 'pro', status: status, trialEndsAt: null, paidUntil: new Date(paidUntilUtc) };
}

describe('myPlan: sentence and button of each status', () => {
  it('free with no trial used invites to try', () => {
    const p = myPlan(free, usage, 'dono', NOW);
    expect(p.status).toBe('gratis');
    expect(p.badge).toBeNull();
    expect(p.sentence).toBe('Você está no plano grátis.');
    expect(p.button).toEqual({ action: 'testar', label: 'Testar o Pro por 14 dias', danger: false });
  });

  it('free with the trial already used invites to subscribe', () => {
    const expired = { ...trial('2026-12-01T12:00:00Z') };
    const p = myPlan(expired, usage, 'dono', NOW);
    expect(p.status).toBe('gratis');
    expect(p.button).toEqual({ action: 'assinar', label: 'Assinar o Pro', danger: false });
  });

  it('trial counts the days in the São Paulo calendar', () => {
    // 21/12 at 1 am in São Paulo: 3 calendar days, even with less than 72h.
    const p = myPlan(trial('2026-12-21T04:00:00Z'), usage, 'dono', NOW);
    expect(p.status).toBe('teste');
    expect(p.badge).toBe('Em teste');
    expect(p.sentence).toBe(
      'Teste do Pro: faltam 3 dias. Você não será cobrado. Em 21/12/2026 sua conta volta para o grátis, a não ser que você assine o Pro.',
    );
    expect(p.button).toEqual({ action: 'cancelar-teste', label: 'Cancelar o teste', danger: true });
  });

  it('a trial with a card still says when the first charge is', () => {
    const p = myPlan(trial('2026-12-21T04:00:00Z'), usage, 'dono', NOW, {
      cycle: 'mensal',
      paymentMethod: 'cartao',
    });
    expect(p.sentence).toBe('Teste do Pro: faltam 3 dias. A primeira cobrança de R$ 79,90 é em 21/12/2026.');
  });

  it('a trial with a saved card says the first charge is on the saved charge date (day 15)', () => {
    const p = myPlan(trial('2026-12-21T04:00:00Z'), usage, 'dono', NOW, {
      cycle: 'mensal',
      paymentMethod: 'cartao',
      nextChargeAt: new Date('2026-12-22T04:00:00Z'),
    });
    expect(p.sentence).toContain('22/12/2026');
  });

  it('a trial with no card never mentions a charge', () => {
    expect(myPlan(trial('2026-12-21T04:00:00Z'), usage, 'dono', NOW).sentence).not.toContain('cobrança');
  });

  it('a trial with 1 day speaks in the singular', () => {
    expect(myPlan(trial('2026-12-19T20:00:00Z'), usage, 'dono', NOW).sentence).toMatch(
      /^Teste do Pro: falta 1 dia\./,
    );
  });

  it('on the last day, the trial ends today', () => {
    // 11:30 pm in São Paulo: still 18/12 there, already 19/12 in UTC.
    const p = myPlan(trial('2026-12-19T02:30:00Z'), usage, 'dono', NOW);
    expect(p.sentence).toBe(
      'O teste do Pro termina hoje. Você não será cobrado. Em 18/12/2026 sua conta volta para o grátis, a não ser que você assine o Pro.',
    );
  });

  it('active Pro shows the next charge', () => {
    const p = myPlan(paid('ativa', '2027-01-18T12:00:00Z'), usage, 'dono', NOW);
    expect(p.status).toBe('pro');
    expect(p.badge).toBe('Pro');
    expect(p.sentence).toBe('Você está no Pro. Próxima cobrança de R$ 79,90 em 18/01/2027.');
    expect(p.button).toEqual({ action: 'cancelar', label: 'Cancelar assinatura', danger: true });
  });

  it('overdue gives the deadline with the 3-day grace', () => {
    const p = myPlan(paid('atrasada', '2026-12-17T12:00:00Z'), usage, 'dono', NOW);
    expect(p.status).toBe('atrasado');
    expect(p.badge).toBe('Atrasado');
    expect(p.sentence).toBe(
      'Não conseguimos receber o pagamento do Pro. Pague até 20/12/2026 para continuar no Pro.',
    );
    expect(p.button).toEqual({ action: 'pagar', label: 'Pagar agora', danger: false });
  });

  it('an expired payment with no billing notice already counts as overdue', () => {
    expect(myPlanStatus(paid('ativa', '2026-12-17T12:00:00Z'), NOW)).toBe('atrasado');
  });

  it('overdue beyond the grace goes back to free', () => {
    expect(myPlanStatus(paid('atrasada', '2026-12-10T12:00:00Z'), NOW)).toBe('gratis');
  });

  it('cancelled still in the paid period says until when it holds', () => {
    const p = myPlan(paid('cancelada', '2027-01-05T12:00:00Z'), usage, 'dono', NOW);
    expect(p.status).toBe('cancelado');
    expect(p.badge).toBe('Cancelado');
    expect(p.sentence).toBe(
      'Você cancelou o Pro. Ele vale até 05/01/2027 e depois sua conta volta para o grátis.',
    );
    expect(p.button).toEqual({ action: 'voltar', label: 'Voltar a assinar', danger: false });
  });

  it('admin and member get no button', () => {
    expect(myPlan(free, usage, 'admin', NOW).button).toBeNull();
    expect(myPlan(paid('ativa', '2027-01-18T12:00:00Z'), usage, 'membro', NOW).button).toBeNull();
    expect(myPlan(free, usage, undefined, NOW).button).toBeNull();
  });
});

describe('myPlan: usage', () => {
  it('on free shows the limits', () => {
    expect(myPlan(free, usage, 'dono', NOW).usage).toEqual([
      { label: 'Obras ativas', value: '2 de 3' },
      { label: 'Fotos', value: 'até 30 por obra' },
      { label: 'Espaço de fotos da conta', value: '120 MB de 500 MB' },
    ]);
  });

  it('on Pro, projects and photos have no limit; the space is the same', () => {
    const p = myPlan(trial('2027-01-01T12:00:00Z'), { activeProjects: 4, usedSpace: 120 * MB }, 'dono', NOW);
    expect(p.usage).toEqual([
      { label: 'Obras ativas', value: '4, sem limite' },
      { label: 'Fotos', value: 'sem limite por obra' },
      { label: 'Espaço de fotos da conta', value: '120 MB de 500 MB' },
    ]);
    expect(p.usedSpacePercent).toBe(24);
  });

  it('little space used does not show as 0 MB, and the bar does not go past 100', () => {
    expect(myPlan(free, { activeProjects: 0, usedSpace: 300_000 }, 'dono', NOW).usage[2]?.value).toBe(
      'menos de 1 MB de 500 MB',
    );
    expect(myPlan(free, { activeProjects: 0, usedSpace: 0 }, 'dono', NOW).usage[2]?.value).toBe(
      '0 MB de 500 MB',
    );
    expect(myPlan(free, { activeProjects: 0, usedSpace: 600 * MB }, 'dono', NOW).usedSpacePercent).toBe(100);
  });
});
