import type { Subscription } from '../entities';
import { todayInSaoPaulo } from '@/lib/dates';
import { ACTIVE_PROJECTS_ON_FREE, currentPlan } from './plans';

// Notices at the top of Início during the Pro trial (issue 204). Which one shows is a
// pure function of the subscription and the clock, so it is tested with a fixed time.

export const TRIAL_NOTICE_STAGES = ['day10', 'day13', 'day14', 'ended'] as const;
export type TrialNoticeStage = (typeof TRIAL_NOTICE_STAGES)[number];

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

/** Whole São Paulo calendar days from `now` to `end` (0 on the last day). */
export function daysLeft(end: Date, now: Date): number {
  return Math.round(
    (Date.parse(`${todayInSaoPaulo(end)}T00:00:00Z`) - Date.parse(`${todayInSaoPaulo(now)}T00:00:00Z`)) /
      ONE_DAY_MS,
  );
}

/**
 * The notice for today, or null. Nothing shows when the account already has a
 * subscription at the gateway (card or Pix chosen): the payment banners cover it.
 * `ended` is for a trial that is over, on Free, with nothing subscribed.
 */
export function trialNoticeStage(
  a: Subscription,
  hasGatewaySubscription: boolean,
  now: Date,
): TrialNoticeStage | null {
  if (hasGatewaySubscription || a.status !== 'teste' || a.trialEndsAt === null) return null;
  if (a.trialEndsAt.getTime() <= now.getTime()) {
    return currentPlan(a, now) === 'free' ? 'ended' : null;
  }
  const left = daysLeft(a.trialEndsAt, now);
  if (left === 0) return 'day14';
  if (left === 1) return 'day13';
  if (left >= 2 && left <= 4) return 'day10';
  return null;
}

/**
 * Extra line about projects beyond the Free limit, only when there are more active
 * projects than Free allows. The count of "oldest stay editable" is the same rule as
 * `readOnlyProjects`; nothing is duplicated here, only the numbers are passed on.
 */
export function projectsBeyondFree(
  activeCount: number,
  limit: number = ACTIVE_PROJECTS_ON_FREE,
): { count: number; limit: number } | null {
  return activeCount > limit ? { count: activeCount, limit: limit } : null;
}

/** The cookie value that remembers a closed notice: company and stage. */
export function dismissalValue(companyId: string, stage: TrialNoticeStage): string {
  return `${companyId}:${stage}`;
}

/** Hidden only for the same company and the same stage; the next stage shows again. */
export function isDismissed(cookie: string | undefined, companyId: string, stage: TrialNoticeStage): boolean {
  return cookie === dismissalValue(companyId, stage);
}
