import type { Subscription, ProBillingCycle, BillingData } from '../entities';
import { formatDate, todayInSaoPaulo } from '@/lib/dates';
import { billing as T } from '@/i18n/pt-BR/billing';
import { endOfDay, addDays, trialEndsAt } from './billing';
import { trialNoticeStage } from './trial-notice';
import { GRACE_DAYS, TRIAL_DAYS, currentPlan } from './plans';

// Texts of the Pro billing screens and bands (#79). They are the marketing ones
// in issue #79 (Héber, 18/12). Where the text says R$ 79,90, whoever chose the
// yearly plan sees R$ 799.

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

/** "R$ 79,90" or "R$ 799", as marketing writes it. */
export function priceInText(cycle: ProBillingCycle | null): string {
  return cycle === 'anual' ? 'R$ 799' : 'R$ 79,90';
}

/** DD/MM/YYYY in the São Paulo time zone. */
export function dateInText(instant: Date): string {
  return formatDate(todayInSaoPaulo(instant));
}

/** The trial end date if it starts now. */
export function trialEndStartingNow(now: Date): Date {
  return endOfDay(addDays(todayInSaoPaulo(now), TRIAL_DAYS));
}

/** What the "Teste o Pro" screen shows if the trial starts now: the end and the two reminders (day 10 and day 13). */
export interface TrialSummary {
  endsAt: Date;
  firstReminder: string;
  secondReminder: string;
}

export function trialSummary(now: Date): TrialSummary {
  const today = todayInSaoPaulo(now);
  const dayMonth = (days: number) => formatDate(addDays(today, days)).slice(0, 5);
  return { endsAt: trialEndsAt(now), firstReminder: dayMonth(9), secondReminder: dayMonth(12) };
}

/** Until when it is possible to pay without leaving Pro: the end of the paid period plus the grace. */
export function payBy(paidUntil: Date): Date {
  return new Date(paidUntil.getTime() + GRACE_DAYS * ONE_DAY_MS);
}

export const CHOICE = {
  title: T.choice.title,
  anual: { label: T.choice.annual.label, text: T.choice.annual.text },
  mensal: { label: T.choice.monthly.label, text: T.choice.monthly.text },
  button: T.choice.button,
} as const;

export function cardTrialText(cycle: ProBillingCycle, end: Date): string {
  return T.trial.withCard(priceInText(cycle), dateInText(end));
}

export function pixTrialText(cycle: ProBillingCycle, end: Date): string {
  return T.trial.withPix(priceInText(cycle), dateInText(end));
}

export function cancelText(onTrial: boolean, until: Date): { title: string; text: string } {
  return onTrial
    ? {
        title: T.cancel.trialTitle,
        text: T.cancel.trialText(dateInText(until), TRIAL_DAYS),
      }
    : {
        title: T.cancel.subscriptionTitle,
        text: T.cancel.subscriptionText(dateInText(until)),
      };
}

/** The cancel screen: whether it is still the trial and until when Pro lasts after canceling. */
export function cancelScreen(a: Subscription, now: Date): { onTrial: boolean; title: string; text: string } {
  const onTrial = a.status === 'teste' && a.trialEndsAt !== null && a.trialEndsAt.getTime() > now.getTime();
  const until = (onTrial ? a.trialEndsAt : a.paidUntil) ?? a.trialEndsAt ?? now;
  return { onTrial: onTrial, ...cancelText(onTrial, until) };
}

export function cancelConfirmation(until: Date): string {
  return T.cancel.confirmation(dateInText(until));
}

export const PIX = {
  title: T.pix.title,
  text: T.pix.text,
  copy: T.pix.copy,
  copied: T.pix.copied,
} as const;

export type BandType = 'fim-do-teste' | 'pix-pronto' | 'atrasado' | 'voltou-ao-gratis';

export interface PlanBand {
  type: BandType;
  text: string;
  /** 'pagar' shows the Pagar agora button; 'ver' the Ver meu plano link. */
  action: 'pagar' | 'ver' | null;
}

type Billing = Pick<BillingData, 'cycle' | 'paymentMethod' | 'pendingChargeId'> & {
  nextChargeAt?: Date | null;
  gatewaySubscriptionId?: string | null;
};

/**
 * The band at the top of the project Home, if any. The ones asking for payment
 * only appear for whoever can pay (the owner); the return to Free, for everyone.
 */
export function planBand(a: Subscription, c: Billing, canSubscribe: boolean, now: Date): PlanBand | null {
  // The trial notice of Início (issue 204) speaks for a trial with no card: no strip on top of it.
  if (trialNoticeStage(a, c, now) !== null) return null;
  const current = currentPlan(a, now);
  if (current === 'free') {
    if (a.plan !== 'pro') return null;
    return {
      type: 'voltou-ao-gratis',
      text: T.banner.backToFree,
      action: null,
    };
  }
  if (!canSubscribe || a.status === 'cancelada') return null;
  const price = priceInText(c.cycle);
  const t = now.getTime();
  const onTrial = a.status === 'teste' && a.trialEndsAt !== null && a.trialEndsAt.getTime() > t;

  if (a.status === 'atrasada' && c.paymentMethod !== 'pix' && a.paidUntil) {
    return {
      type: 'atrasado',
      text: T.banner.overdue(dateInText(payBy(a.paidUntil))),
      action: 'pagar',
    };
  }

  // Pix: at the end of the trial (the trial ended and the grace is running) or when
  // the gateway opened the month's Pix.
  const pixAtTrialEnd = a.status === 'teste' && !onTrial;
  if (c.paymentMethod === 'pix' && a.paidUntil && (pixAtTrialEnd || c.pendingChargeId)) {
    return {
      type: 'pix-pronto',
      text: T.banner.pixReady(price, dateInText(payBy(a.paidUntil))),
      action: 'pagar',
    };
  }

  if (onTrial && a.trialEndsAt) {
    const days = Math.round(
      (Date.parse(`${todayInSaoPaulo(a.trialEndsAt)}T00:00:00Z`) -
        Date.parse(`${todayInSaoPaulo(now)}T00:00:00Z`)) /
        ONE_DAY_MS,
    );
    if (days > 3) return null;
    const end = dateInText(a.trialEndsAt);
    return {
      type: 'fim-do-teste',
      text:
        c.paymentMethod === 'pix'
          ? T.banner.trialEndsPix(end, price)
          : c.paymentMethod === 'cartao'
            ? T.banner.trialEndsCard(end, price)
            : T.banner.trialEndsNoCard(end),
      action: 'ver',
    };
  }
  return null;
}

export type GatewayReturn = 'feito' | 'sem-concluir' | 'teste';

export interface ReturnNotice {
  tone: 'sucesso' | 'alerta';
  text: string;
  /** Try again, when the person left Asaas without finishing. */
  tryAgain: boolean;
}

/** The Home notice when the person returns from Asaas or starts the trial with Pix. */
export function returnNotice(
  returnState: GatewayReturn,
  a: Subscription,
  c: Billing,
  now: Date,
): ReturnNotice {
  if (returnState === 'sem-concluir') {
    return currentPlan(a, now) === 'pro'
      ? {
          tone: 'alerta',
          text: T.comeBack.unfinishedPro,
          tryAgain: false,
        }
      : {
          tone: 'alerta',
          text: T.comeBack.unfinishedFree,
          tryAgain: true,
        };
  }
  const onTrial = a.status === 'teste' && a.trialEndsAt && a.trialEndsAt.getTime() > now.getTime();
  // Back from the Asaas page during the trial: its page says "Pagamento confirmado", but nothing
  // is charged now, so we say the card was saved and when the first charge is.
  if (returnState === 'feito' && onTrial) {
    return c.paymentMethod === 'cartao' && c.nextChargeAt
      ? {
          tone: 'sucesso',
          text: T.comeBack.cardSaved(priceInText(c.cycle), dateInText(c.nextChargeAt)),
          tryAgain: false,
        }
      : { tone: 'sucesso', text: T.comeBack.waiting, tryAgain: false };
  }
  if (onTrial && a.trialEndsAt) {
    return {
      tone: 'sucesso',
      text: T.comeBack.trialStarted(dateInText(a.trialEndsAt)),
      tryAgain: false,
    };
  }
  if (a.status === 'ativa' && a.paidUntil) {
    const text =
      c.paymentMethod === 'pix'
        ? T.comeBack.paidPix(dateInText(a.paidUntil))
        : T.comeBack.activeCard(priceInText(c.cycle), dateInText(a.paidUntil));
    return { tone: 'sucesso', text: text, tryAgain: false };
  }
  // The Asaas notice has not arrived yet: Pro shows up as soon as it confirms.
  return {
    tone: 'sucesso',
    text: T.comeBack.waiting,
    tryAgain: false,
  };
}
