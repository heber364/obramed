import type { BillingData, Subscription } from '../entities';
import { todayInSaoPaulo } from '@/lib/dates';
import { ACTIVE_PROJECTS_ON_FREE, currentPlan } from './plans';

// Notices of the Pro trial at the top of Início (issue 204): one at a time, closable.

export const TRIAL_NOTICE_STAGES = ['day10', 'day13', 'day14', 'ended'] as const;
export type TrialNoticeStage = (typeof TRIAL_NOTICE_STAGES)[number];

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

type Billing = Pick<BillingData, 'paymentMethod'> & { gatewaySubscriptionId?: string | null };

/** Days on the São Paulo calendar between today and the instant's date. */
export function daysUntil(instant: Date, now: Date): number {
  const from = Date.parse(`${todayInSaoPaulo(now)}T00:00:00Z`);
  const to = Date.parse(`${todayInSaoPaulo(instant)}T00:00:00Z`);
  return Math.round((to - from) / ONE_DAY_MS);
}

/**
 * Which notice the trial shows today, or null. Day 10 to 12 (4 to 2 days left), day 13 (1 left), day 14
 * (last day) and, once the trial is over and the person never subscribed, "ended". Nothing shows once
 * a card or Pix was chosen (a gateway subscription exists).
 */
export function trialNoticeStage(a: Subscription, c: Billing, now: Date): TrialNoticeStage | null {
  if (a.plan !== 'pro' || a.status !== 'teste' || a.trialEndsAt === null) return null;
  if (c.paymentMethod !== null || (c.gatewaySubscriptionId ?? null) !== null) return null;
  if (currentPlan(a, now) === 'pro') {
    const left = daysUntil(a.trialEndsAt, now);
    if (left === 0) return 'day14';
    if (left === 1) return 'day13';
    if (left >= 2 && left <= 4) return 'day10';
    return null;
  }
  return a.trialEndsAt.getTime() <= now.getTime() ? 'ended' : null;
}

/**
 * The extra line about active projects beyond the Free limit: how many the person has and how many stay
 * editable (the oldest ones, as `readOnlyProjects`), or null when everything still fits.
 */
export function overLimitNotice(
  activeProjects: number,
  limit: number = ACTIVE_PROJECTS_ON_FREE,
): { projects: number; limit: number } | null {
  return activeProjects > limit ? { projects: activeProjects, limit } : null;
}

/** The value of the closing cookie: it names the company and the stage that was closed. */
export function dismissalValue(companyId: string, stage: TrialNoticeStage): string {
  return `${companyId}:${stage}`;
}

/** Hidden only when the cookie has the same company and the same stage; the next stage shows again. */
export function isDismissed(cookie: string | undefined, companyId: string, stage: TrialNoticeStage): boolean {
  return cookie === dismissalValue(companyId, stage);
}
