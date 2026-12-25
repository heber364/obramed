import { describe, expect, it } from 'vitest';
import type { Subscription } from '@/domain/entities';
import {
  GRACE_DAYS,
  PHOTOS_PER_PROJECT_ON_FREE,
  photoLimitPerProject,
  projectLimit,
  readOnlyProjects,
  currentPlan,
  canChangePlan,
} from '@/domain/rules/plans';

const DIA = 24 * 60 * 60 * 1000;
const agora = new Date('2026-12-18T12:00:00Z');
const em = (dias: number) => new Date(agora.getTime() + dias * DIA);
const assinatura = (a: Partial<Subscription>): Subscription => ({
  plan: 'free',
  status: null,
  trialEndsAt: null,
  paidUntil: null,
  ...a,
});

describe('planoVigente', () => {
  it('Grátis é Grátis, mesmo com datas', () => {
    expect(currentPlan(assinatura({}), agora)).toBe('free');
    expect(currentPlan(assinatura({ paidUntil: em(30) }), agora)).toBe('free');
  });

  it('teste do Pro vale até o fim do teste', () => {
    expect(currentPlan(assinatura({ plan: 'pro', status: 'teste', trialEndsAt: em(1) }), agora)).toBe('pro');
    expect(currentPlan(assinatura({ plan: 'pro', status: 'teste', trialEndsAt: em(-1) }), agora)).toBe(
      'free',
    );
  });

  it('Pro pago vale até pago_ate mais a carência', () => {
    expect(GRACE_DAYS).toBe(3);
    expect(currentPlan(assinatura({ plan: 'pro', status: 'ativa', paidUntil: em(10) }), agora)).toBe('pro');
    expect(currentPlan(assinatura({ plan: 'pro', status: 'atrasada', paidUntil: em(-2) }), agora)).toBe(
      'pro',
    );
    expect(currentPlan(assinatura({ plan: 'pro', status: 'atrasada', paidUntil: em(-4) }), agora)).toBe(
      'free',
    );
  });

  it('cancelado vale até pago_ate, sem carência (#79)', () => {
    expect(currentPlan(assinatura({ plan: 'pro', status: 'cancelada', paidUntil: em(1) }), agora)).toBe(
      'pro',
    );
    expect(currentPlan(assinatura({ plan: 'pro', status: 'cancelada', paidUntil: em(-1) }), agora)).toBe(
      'free',
    );
  });

  it('teste com Pix vencido: a carência é o prazo do primeiro Pix (#79)', () => {
    const pix = { plan: 'pro' as const, status: 'teste' as const, trialEndsAt: em(-1), paidUntil: em(-1) };
    expect(currentPlan(assinatura(pix), agora)).toBe('pro');
    expect(currentPlan(assinatura({ ...pix, trialEndsAt: em(-4), paidUntil: em(-4) }), agora)).toBe('free');
  });

  it('teste vencido não vira Pro pela data de teste em situação ativa', () => {
    expect(currentPlan(assinatura({ plan: 'pro', status: 'ativa', trialEndsAt: em(5) }), agora)).toBe('free');
  });
});

describe('limites', () => {
  it('Grátis tem 3 obras e 30 fotos por obra; Pro, sem limite', () => {
    expect(projectLimit('free')).toBe(3);
    expect(projectLimit('pro')).toBeNull();
    expect(PHOTOS_PER_PROJECT_ON_FREE).toBe(30);
    expect(photoLimitPerProject('free')).toBe(30);
    expect(photoLimitPerProject('pro')).toBeNull();
  });

  it('só consulta: as ativas além do limite, pela ordem de criação', () => {
    const obras = [
      { id: 'e', createdAt: em(-1) },
      { id: 'a', createdAt: em(-5) },
      { id: 'c', createdAt: em(-3) },
      { id: 'b', createdAt: em(-4) },
      { id: 'd', createdAt: em(-3) },
    ];
    expect(readOnlyProjects(obras, 3)).toEqual(new Set(['d', 'e']));
    expect(readOnlyProjects(obras, null)).toEqual(new Set());
    expect(readOnlyProjects(obras.slice(0, 2), 3)).toEqual(new Set());
  });
});

describe('podeMudarOPlano', () => {
  it('só o dono muda o plano', () => {
    expect(canChangePlan('dono')).toBe(true);
    expect(canChangePlan('admin')).toBe(false);
    expect(canChangePlan('membro')).toBe(false);
    expect(canChangePlan(undefined)).toBe(false);
  });
});
