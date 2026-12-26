import type { Subscription, BillingData, Role } from '../entities';
import { formatDate, todayInSaoPaulo } from '@/lib/dates';
import { formatReais } from '@/lib/money';
import { billing } from '@/i18n/pt-BR/billing';
import { QUOTA_PER_COMPANY } from './photos';
import {
  GRACE_DAYS,
  TRIAL_DAYS,
  PHOTOS_PER_PROJECT_ON_FREE,
  ACTIVE_PROJECTS_ON_FREE,
  currentPlan,
  canChangePlan,
} from './plans';

const T = billing.myPlan;

// My plan screen (#76): what situation the account is in, the top sentence and
// the button. The texts are the marketing ones, approved by Héber on 18/12.

/** Price of Pro per month, in cents (Héber, 18/12). The yearly plan arrives with billing (#79). */
export const PRO_PRICE_CENTS = 7990;

export type MyPlanStatus = 'gratis' | 'teste' | 'pro' | 'atrasado' | 'cancelado';

/** What the button at the end of the screen does. The billing flow does the work (#79). */
export type PlanAction = 'testar' | 'assinar' | 'cancelar-teste' | 'cancelar' | 'pagar' | 'voltar';

export interface PlanButton {
  action: PlanAction;
  label: string;
  /** Cancel: the screen separates the button with the red line. */
  danger: boolean;
}

export interface UsageRow {
  label: string;
  value: string;
}

export interface MyPlan {
  status: MyPlanStatus;
  /** Badge next to the PRO seal. On Free there is no seal and no badge. */
  badge: string | null;
  sentence: string;
  /** null for admin and member: the screen shows NOT_OWNER_NOTICE. */
  button: PlanButton | null;
  usage: UsageRow[];
  /** From 0 to 100, for the account's photo space bar. */
  usedSpacePercent: number;
}

export interface AccountUsage {
  activeProjects: number;
  /** Bytes of the photos and thumbnails not deleted. */
  usedSpace: number;
}

export const NOT_OWNER_NOTICE = T.notOwner;

const ONE_DAY_MS = 24 * 60 * 60 * 1000;
const ONE_MB = 1024 * 1024;

const BADGES: Record<MyPlanStatus, string | null> = {
  gratis: null,
  teste: T.labels.trial,
  pro: T.labels.pro,
  atrasado: T.labels.overdue,
  cancelado: T.labels.cancelled,
};

/** Civil date of an instant in the São Paulo time zone, as DD/MM/YYYY. */
function dateInSaoPaulo(instant: Date): string {
  return formatDate(todayInSaoPaulo(instant));
}

/** Days on the São Paulo calendar between today and the instant's date. */
function daysUntil(instant: Date, now: Date): number {
  const from = Date.parse(`${todayInSaoPaulo(now)}T00:00:00Z`);
  const to = Date.parse(`${todayInSaoPaulo(instant)}T00:00:00Z`);
  return Math.round((to - from) / ONE_DAY_MS);
}

/**
 * What situation the account is in. The plan in force counts: a Pro that ended
 * for good (trial expired, payment past the grace period) is Free for the screen.
 */
export function myPlanStatus(a: Subscription, now: Date): MyPlanStatus {
  if (currentPlan(a, now) === 'free') return 'gratis';
  if (a.status === 'teste' && a.trialEndsAt !== null && a.trialEndsAt.getTime() > now.getTime())
    return 'teste';
  if (a.status === 'atrasada') return 'atrasado';
  if (a.status === 'cancelada') return 'cancelado';
  // Paid and up to date. If the payment is overdue and billing has not marked
  // the delay yet, the grace is already running: the screen treats it as overdue.
  if (a.paidUntil !== null && a.paidUntil.getTime() <= now.getTime()) return 'atrasado';
  return 'pro';
}

/** Cycle and payment method: they change the price and the Pix text (#79). */
export type MyPlanBilling = Pick<BillingData, 'cycle' | 'paymentMethod'> & {
  /** Day of the first/next charge. With a card saved in the trial it is day 15. */
  nextChargeAt?: Date | null;
};

const NO_BILLING: MyPlanBilling = { cycle: null, paymentMethod: null };

function topSentence(s: MyPlanStatus, a: Subscription, now: Date, c: MyPlanBilling): string {
  const price = c.cycle === 'anual' ? 'R$ 799' : `R$ ${formatReais(PRO_PRICE_CENTS)}`;
  const pix = c.paymentMethod === 'pix';
  switch (s) {
    case 'gratis':
      return T.sentence.free;
    case 'teste': {
      const end = a.trialEndsAt as Date;
      const billing = pix
        ? T.sentence.trialPix(dateInSaoPaulo(end), price)
        : c.paymentMethod === 'cartao'
          ? T.sentence.trialCard(price, dateInSaoPaulo(c.nextChargeAt ?? end))
          : T.sentence.trialNoCard(dateInSaoPaulo(end));
      const days = daysUntil(end, now);
      if (days <= 0) return T.sentence.trialEndsToday(billing);
      return T.sentence.trialDays(days, billing);
    }
    case 'pro':
      return pix
        ? T.sentence.proPix(dateInSaoPaulo(a.paidUntil as Date), price)
        : T.sentence.proCard(price, dateInSaoPaulo(a.paidUntil as Date));
    case 'atrasado': {
      const limit = new Date((a.paidUntil as Date).getTime() + GRACE_DAYS * ONE_DAY_MS);
      return T.sentence.overdue(dateInSaoPaulo(limit));
    }
    case 'cancelado':
      return T.sentence.cancelled(dateInSaoPaulo(a.paidUntil as Date));
  }
}

function buttonForStatus(s: MyPlanStatus, trialUsed: boolean): PlanButton {
  switch (s) {
    case 'gratis':
      return trialUsed
        ? { action: 'assinar', label: T.button.subscribe, danger: false }
        : { action: 'testar', label: T.button.startTrial(TRIAL_DAYS), danger: false };
    case 'teste':
      return { action: 'cancelar-teste', label: T.button.cancelTrial, danger: true };
    case 'pro':
      return { action: 'cancelar', label: T.button.cancel, danger: true };
    case 'atrasado':
      return { action: 'pagar', label: T.button.payNow, danger: false };
    case 'cancelado':
      return { action: 'voltar', label: T.button.resubscribe, danger: false };
  }
}

function megabytes(bytes: number): string {
  if (bytes > 0 && bytes < ONE_MB) return T.usage.lessThanOneMb;
  return T.usage.megabytes(Math.round(bytes / ONE_MB));
}

/** Everything the My plan screen shows, already with the texts. */
export function myPlan(
  a: Subscription,
  usage: AccountUsage,
  role: Role | undefined,
  now: Date,
  billing: MyPlanBilling = NO_BILLING,
): MyPlan {
  const status = myPlanStatus(a, now);
  const onPro = status !== 'gratis';
  return {
    status: status,
    badge: BADGES[status],
    sentence: topSentence(status, a, now, billing),
    button: canChangePlan(role) ? buttonForStatus(status, a.trialEndsAt !== null) : null,
    usage: [
      {
        label: T.usage.activeProjects,
        value: onPro
          ? T.usage.activeProjectsPro(usage.activeProjects)
          : T.usage.activeProjectsFree(usage.activeProjects, ACTIVE_PROJECTS_ON_FREE),
      },
      {
        label: T.usage.photos,
        value: onPro ? T.usage.photosPro : T.usage.photosFree(PHOTOS_PER_PROJECT_ON_FREE),
      },
      {
        label: T.usage.photoSpace,
        value: T.usage.photoSpaceOf(megabytes(usage.usedSpace), Math.round(QUOTA_PER_COMPANY / ONE_MB)),
      },
    ],
    usedSpacePercent: Math.min(100, Math.max(0, Math.round((usage.usedSpace / QUOTA_PER_COMPANY) * 100))),
  };
}
