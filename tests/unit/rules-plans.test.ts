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

const DAY = 24 * 60 * 60 * 1000;
const now = new Date('2026-12-18T12:00:00Z');
const em = (days: number) => new Date(now.getTime() + days * DAY);
const subscription = (a: Partial<Subscription>): Subscription => ({
  plan: 'free',
  status: null,
  trialEndsAt: null,
  paidUntil: null,
  ...a,
});

describe('currentPlan', () => {
  it('Free is Free, even with dates', () => {
    expect(currentPlan(subscription({}), now)).toBe('free');
    expect(currentPlan(subscription({ paidUntil: em(30) }), now)).toBe('free');
  });

  it('the Pro trial holds until the end of the trial', () => {
    expect(currentPlan(subscription({ plan: 'pro', status: 'teste', trialEndsAt: em(1) }), now)).toBe('pro');
    expect(currentPlan(subscription({ plan: 'pro', status: 'teste', trialEndsAt: em(-1) }), now)).toBe(
      'free',
    );
  });

  it('paid Pro holds until pago_ate plus the grace', () => {
    expect(GRACE_DAYS).toBe(3);
    expect(currentPlan(subscription({ plan: 'pro', status: 'ativa', paidUntil: em(10) }), now)).toBe('pro');
    expect(currentPlan(subscription({ plan: 'pro', status: 'atrasada', paidUntil: em(-2) }), now)).toBe(
      'pro',
    );
    expect(currentPlan(subscription({ plan: 'pro', status: 'atrasada', paidUntil: em(-4) }), now)).toBe(
      'free',
    );
  });

  it('cancelled holds until pago_ate, with no grace (issue 79)', () => {
    expect(currentPlan(subscription({ plan: 'pro', status: 'cancelada', paidUntil: em(1) }), now)).toBe(
      'pro',
    );
    expect(currentPlan(subscription({ plan: 'pro', status: 'cancelada', paidUntil: em(-1) }), now)).toBe(
      'free',
    );
  });

  it('expired Pix trial: the grace is the deadline of the first Pix (issue 79)', () => {
    const pix = { plan: 'pro' as const, status: 'teste' as const, trialEndsAt: em(-1), paidUntil: em(-1) };
    expect(currentPlan(subscription(pix), now)).toBe('pro');
    expect(currentPlan(subscription({ ...pix, trialEndsAt: em(-4), paidUntil: em(-4) }), now)).toBe('free');
  });

  it('an expired trial does not become Pro through the trial date on an active status', () => {
    expect(currentPlan(subscription({ plan: 'pro', status: 'ativa', trialEndsAt: em(5) }), now)).toBe('free');
  });
});

describe('limits', () => {
  it('Free has 3 projects and 30 photos per project; Pro, no limit', () => {
    expect(projectLimit('free')).toBe(3);
    expect(projectLimit('pro')).toBeNull();
    expect(PHOTOS_PER_PROJECT_ON_FREE).toBe(30);
    expect(photoLimitPerProject('free')).toBe(30);
    expect(photoLimitPerProject('pro')).toBeNull();
  });

  it('view only: the active ones beyond the limit, by creation order', () => {
    const projects = [
      { id: 'e', createdAt: em(-1) },
      { id: 'a', createdAt: em(-5) },
      { id: 'c', createdAt: em(-3) },
      { id: 'b', createdAt: em(-4) },
      { id: 'd', createdAt: em(-3) },
    ];
    expect(readOnlyProjects(projects, 3)).toEqual(new Set(['d', 'e']));
    expect(readOnlyProjects(projects, null)).toEqual(new Set());
    expect(readOnlyProjects(projects.slice(0, 2), 3)).toEqual(new Set());
  });
});

describe('canChangePlan', () => {
  it('only the owner changes the plan', () => {
    expect(canChangePlan('dono')).toBe(true);
    expect(canChangePlan('admin')).toBe(false);
    expect(canChangePlan('membro')).toBe(false);
    expect(canChangePlan(undefined)).toBe(false);
  });
});
