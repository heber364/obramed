// Trial notices at the top of Início (issue 204): which stage shows, the extra line about
// projects beyond the Free limit, and the closing cookie value.
import { describe, expect, it } from 'vitest';
import type { Subscription } from '@/domain/entities';
import {
  dismissalValue,
  isDismissed,
  projectsBeyondFree,
  trialNoticeStage,
} from '@/domain/rules/trial-notice';

// The trial ends at the end of 27/12 in São Paulo.
const END = new Date('2026-12-28T02:59:59.999Z');
const at = (day: number, hour = 15) => new Date(`2026-12-${day}T${String(hour).padStart(2, '0')}:00:00Z`);

const trial: Subscription = { plan: 'pro', status: 'teste', trialEndsAt: END, paidUntil: END };

describe('trialNoticeStage', () => {
  it.each([
    [22, null], // 5 days left
    [23, 'day10'], // 4 days left
    [24, 'day10'],
    [25, 'day10'], // 2 days left
    [26, 'day13'], // 1 day left
    [27, 'day14'], // last day
  ] as const)('on 12/%i: %s', (day, stage) => {
    expect(trialNoticeStage(trial, false, at(day))).toBe(stage);
  });

  it('last day is still day 14 at 23:30 São Paulo', () => {
    expect(trialNoticeStage(trial, false, new Date('2026-12-28T02:30:00Z'))).toBe('day14');
  });

  it('ended: trial over, on Free, nothing subscribed', () => {
    const over: Subscription = { ...trial, paidUntil: new Date('2026-12-27T12:00:00Z') };
    expect(trialNoticeStage(over, false, at(31))).toBe('ended');
  });

  it('nothing shows when there is a subscription at the gateway', () => {
    expect(trialNoticeStage(trial, true, at(26))).toBeNull();
    const over: Subscription = { ...trial, paidUntil: new Date('2026-12-27T12:00:00Z') };
    expect(trialNoticeStage(over, true, at(31))).toBeNull();
  });

  it('nothing for free accounts, active Pro or canceled', () => {
    const free: Subscription = { plan: 'free', status: null, trialEndsAt: null, paidUntil: null };
    expect(trialNoticeStage(free, false, at(26))).toBeNull();
    expect(trialNoticeStage({ ...trial, status: 'ativa', trialEndsAt: null }, false, at(26))).toBeNull();
    expect(trialNoticeStage({ ...trial, status: 'cancelada' }, false, at(26))).toBeNull();
  });
});

describe('projectsBeyondFree', () => {
  it('only when there are more active projects than the limit', () => {
    expect(projectsBeyondFree(2, 3)).toBeNull();
    expect(projectsBeyondFree(3, 3)).toBeNull();
    expect(projectsBeyondFree(5, 3)).toEqual({ count: 5, limit: 3 });
    expect(projectsBeyondFree(2, 1)).toEqual({ count: 2, limit: 1 });
  });

  it('uses the Free limit of the plan by default', () => {
    expect(projectsBeyondFree(4)).toEqual({ count: 4, limit: 3 });
  });
});

describe('closing a notice', () => {
  const company = '11111111-1111-4111-8111-111111111111';
  const other = '22222222-2222-4222-8222-222222222222';

  it('hidden for the same company and stage only', () => {
    const cookie = dismissalValue(company, 'day10');
    expect(isDismissed(cookie, company, 'day10')).toBe(true);
    expect(isDismissed(cookie, company, 'day13')).toBe(false);
    expect(isDismissed(cookie, other, 'day10')).toBe(false);
    expect(isDismissed(undefined, company, 'day10')).toBe(false);
  });
});
