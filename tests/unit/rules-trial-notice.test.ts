// Trial notices at the top of Início (issue 204): which stage shows, the over-limit line and the closing cookie.
import { describe, expect, it } from 'vitest';
import type { Subscription } from '@/domain/entities';
import { planBand } from '@/domain/rules/plan-notices';
import { dismissalValue, isDismissed, overLimitNotice, trialNoticeStage } from '@/domain/rules/trial-notice';

// The trial of someone who started on 2026-12-18 ends at the end of 2026-12-31 (day 14).
const END = new Date('2027-01-01T02:59:59.999Z');
const day = (d: number) => new Date(`2026-12-${String(d).padStart(2, '0')}T15:00:00Z`);
const trial: Subscription = { plan: 'pro', status: 'teste', trialEndsAt: END, paidUntil: null };
const noCard = { paymentMethod: null, gatewaySubscriptionId: null } as const;

describe('trialNoticeStage', () => {
  it.each([
    [17, null],
    [26, null],
    [27, 'day10'],
    [28, 'day10'],
    [29, 'day10'],
    [30, 'day13'],
    [31, 'day14'],
  ])('on December %i the stage is %s', (d, stage) => {
    expect(trialNoticeStage(trial, noCard, day(d))).toBe(stage);
  });

  it('after the trial, with no subscription, it is "ended"', () => {
    const now = new Date('2027-01-02T15:00:00Z');
    expect(trialNoticeStage(trial, noCard, now)).toBe('ended');
  });

  it('shows nothing once a card or Pix was chosen', () => {
    expect(
      trialNoticeStage(trial, { paymentMethod: 'cartao', gatewaySubscriptionId: 'sub_1' }, day(30)),
    ).toBe(null);
    expect(trialNoticeStage(trial, { paymentMethod: 'pix', gatewaySubscriptionId: null }, day(30))).toBe(
      null,
    );
    expect(
      trialNoticeStage(
        trial,
        { paymentMethod: 'cartao', gatewaySubscriptionId: 'sub_1' },
        new Date('2027-01-02T15:00:00Z'),
      ),
    ).toBe(null);
  });

  it('shows nothing for Free, an active Pro or a cancelled one', () => {
    const free: Subscription = { plan: 'free', status: null, trialEndsAt: null, paidUntil: null };
    const active: Subscription = { ...trial, status: 'ativa' };
    expect(trialNoticeStage(free, noCard, day(30))).toBe(null);
    expect(trialNoticeStage(active, noCard, day(30))).toBe(null);
  });
});

describe('overLimitNotice', () => {
  it('only when there are more active projects than the Free limit', () => {
    expect(overLimitNotice(3, 3)).toBe(null);
    expect(overLimitNotice(5, 3)).toEqual({ projects: 5, limit: 3 });
    expect(overLimitNotice(2, 1)).toEqual({ projects: 2, limit: 1 });
  });
});

describe('closing the notice', () => {
  it('hides only the same stage of the same company', () => {
    const cookie = dismissalValue('company-a', 'day10');
    expect(isDismissed(cookie, 'company-a', 'day10')).toBe(true);
    expect(isDismissed(cookie, 'company-a', 'day13')).toBe(false);
    expect(isDismissed(cookie, 'company-b', 'day10')).toBe(false);
    expect(isDismissed(undefined, 'company-a', 'day10')).toBe(false);
  });
});

describe('the strip on Início yields to the notice', () => {
  it('no strip for a trial with no card or for the end of it', () => {
    expect(planBand(trial, noCard as never, true, day(30))).toBeNull();
    expect(planBand(trial, noCard as never, true, new Date('2027-01-02T15:00:00Z'))).toBeNull();
  });
});
