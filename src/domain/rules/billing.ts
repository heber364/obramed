import type { BillingGateway, CheckoutRequest, GatewayCharge, PixPayer } from '../billing';
import type {
  Subscription,
  ProBillingCycle,
  CompanyContext,
  BillingEvent,
  PaymentMethod,
  SubscriptionChange,
  EventResult,
} from '../entities';
import type { BillingRepository, Data } from '../repositories';
import { todayInSaoPaulo } from '@/lib/dates';
import {
  SubscriptionInOtherStatus,
  TRIAL_DAYS,
  currentPlan,
  canChangePlan,
  OnlyOwnerChangesPlan,
  TrialAlreadyUsed,
} from './plans';
import { PRO_PRICE_CENTS } from './my-plan';

// Pro billing through the gateway (#79). Two halves: the payment page request
// (checkout) and reading the webhook notices. The notice only says "something
// changed on object X": what changes always comes from the gateway API, never from the
// notice body. So a fake notice with the right token and a charge that does not exist
// releases nothing.

/** Price per cycle, in cents (Héber and marketing, 12/18): yearly R$ 799. */
export const PRO_PRICES: Readonly<Record<ProBillingCycle, number>> = {
  mensal: PRO_PRICE_CENTS,
  anual: 79900,
};

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Adds days to a YYYY-MM-DD date. */
export function addDays(data: string, days: number): string {
  const [, a, m, d] = DATE_PATTERN.exec(data) ?? [];
  if (!a) throw new Error('data inválida');
  const t = Date.UTC(Number(a), Number(m) - 1, Number(d) + days);
  return new Date(t).toISOString().slice(0, 10);
}

/** Adds a month or a year. 01/31 + 1 month = 02/28 or 02/29 (the last day of the month). */
export function addCycle(data: string, cycle: ProBillingCycle): string {
  const [, a, m, d] = DATE_PATTERN.exec(data) ?? [];
  if (!a) throw new Error('data inválida');
  const year = Number(a) + (cycle === 'anual' ? 1 : 0);
  const month = Number(m) - 1 + (cycle === 'mensal' ? 1 : 0);
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const t = Date.UTC(year, month, Math.min(Number(d), lastDay));
  return new Date(t).toISOString().slice(0, 10);
}

/** The last instant of a day in São Paulo: until when something "is valid until" that day. */
export function endOfDay(data: string): Date {
  if (!DATE_PATTERN.test(data)) throw new Error('data inválida');
  return new Date(`${data}T23:59:59.999-03:00`);
}

/**
 * End of the Pro trial that starts at `now`: the last instant of day 14 in São Paulo
 * (today counts as day 1, so today + 13). The first charge, if any, is on day 15.
 * The same calculation as start_pro_trial in the database (migration 0014).
 */
export function trialEndsAt(now: Date): Date {
  return endOfDay(addDays(todayInSaoPaulo(now), TRIAL_DAYS - 1));
}

/** True while the Pro trial is still running (not started, expired or cancelled: false). */
export function isTrialRunning(a: Subscription, now: Date): boolean {
  return a.status === 'teste' && a.trialEndsAt !== null && a.trialEndsAt.getTime() > now.getTime();
}

/**
 * The day of the first charge of a new subscription (São Paulo date). During the Pro trial it is
 * day 15, the day after the trial ends: the card is saved now and charged only that day. With
 * no trial running (never started, over, or cancelled) it is today.
 */
export function firstChargeDate(a: Subscription, now: Date): string {
  const today = todayInSaoPaulo(now);
  return isTrialRunning(a, now) ? addDays(todayInSaoPaulo(a.trialEndsAt as Date), 1) : today;
}

/**
 * The payment page request. Card only: Asaas refuses Pix in a recurring checkout (issue 200). The first
 * charge is `firstChargeOn` (see `firstChargeDate`); the old trial through the gateway (`withTrial`,
 * 14 days from today) stays only until the contract migration (issue 208). `origin` is the app address
 * (https://...), where the gateway sends the person back to.
 */
export function checkoutRequest(
  cycle: ProBillingCycle,
  withTrial: boolean,
  origin: string,
  now: Date = new Date(),
  firstChargeOn: string = todayInSaoPaulo(now),
): CheckoutRequest {
  const url = new URL(origin);
  const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
  if (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) {
    throw new Error('origem da app precisa ser https');
  }
  const base = url.origin;
  const today = todayInSaoPaulo(now);
  return {
    cycle: cycle,
    amountCents: PRO_PRICES[cycle],
    methods: ['cartao'],
    firstChargeDate: withTrial ? addDays(today, TRIAL_DAYS) : firstChargeOn,
    returnUrls: {
      success: `${base}/plano/retorno?pagamento=feito`,
      cancelled: `${base}/plano/retorno?pagamento=cancelado`,
      expired: `${base}/plano/retorno?pagamento=expirado`,
    },
  };
}

/** What the webhook receives, already validated. Only ids: the rest comes from the API. */
export interface GatewayNotice {
  id: string;
  type: string;
  chargeId: string | null;
  subscriptionId: string | null;
}

const PAYMENT_DONE = new Set(['PAYMENT_CONFIRMED', 'PAYMENT_RECEIVED']);
const PAYMENT_OVERDUE = new Set(['PAYMENT_OVERDUE', 'PAYMENT_CREDIT_CARD_CAPTURE_REFUSED']);
const SUBSCRIPTION_CHANGED = new Set([
  'SUBSCRIPTION_CREATED',
  'SUBSCRIPTION_UPDATED',
  'SUBSCRIPTION_INACTIVATED',
  'SUBSCRIPTION_DELETED',
]);

/** The notice types that change something. The others are accepted and ignored. */
export function noticeMatters(type: string): boolean {
  return (
    PAYMENT_DONE.has(type) ||
    PAYMENT_OVERDUE.has(type) ||
    SUBSCRIPTION_CHANGED.has(type) ||
    type === 'PAYMENT_CREATED'
  );
}

/**
 * Reads the notice object from the gateway API and says what changes in the subscription.
 * null: nothing to do (object that does not exist, not from a Pro subscription,
 * value below the price, or a type that does not matter). A network or gateway
 * error rises as GatewayUnavailable, so the webhook asks for a resend.
 */
export async function eventFromNotice(
  notice: GatewayNotice,
  gateway: BillingGateway,
): Promise<BillingEvent | null> {
  if (!noticeMatters(notice.type)) return null;

  if (SUBSCRIPTION_CHANGED.has(notice.type)) {
    if (!notice.subscriptionId) return null;
    const subscription = await gateway.findSubscription(notice.subscriptionId);
    if (!subscription) return null;
    const base = {
      gateway: gateway.name,
      eventId: notice.id,
      type: notice.type,
      subscriptionId: subscription.id,
      checkoutId: subscription.checkoutId,
      customerId: subscription.customerId,
    };
    if (!subscription.active) {
      return { ...base, change: { status: 'cancelada', nextChargeAt: null, pendingChargeId: null } };
    }
    if (!subscription.cycle || subscription.amountCents < PRO_PRICES[subscription.cycle]) return null;
    const change: SubscriptionChange = {
      cycle: subscription.cycle,
      paymentMethod: subscription.method,
      nextChargeAt: subscription.nextChargeDate ? endOfDay(subscription.nextChargeDate) : null,
    };
    // Subscription created with the first charge in the future: the person chose how to continue
    // during the Pro trial (day 15 is the first charge). It never starts or moves the trial (the
    // database also keeps teste_ate). Pro holds until the end of day 14; if the first charge
    // fails, the grace period counts from there.
    if (
      notice.type === 'SUBSCRIPTION_CREATED' &&
      subscription.createdOn &&
      subscription.nextChargeDate &&
      subscription.nextChargeDate > subscription.createdOn
    ) {
      change.paidUntil = endOfDay(addDays(subscription.nextChargeDate, -1));
    }
    return { ...base, change };
  }

  if (!notice.chargeId) return null;
  const billing = await gateway.findCharge(notice.chargeId);
  if (!billing || billing.removed || !billing.subscriptionId) return null;
  const subscription = await gateway.findSubscription(billing.subscriptionId);
  if (!subscription?.active || !subscription.cycle) return null;
  const base = {
    gateway: gateway.name,
    eventId: notice.id,
    type: notice.type,
    subscriptionId: subscription.id,
    checkoutId: subscription.checkoutId ?? billing.checkoutId,
    customerId: subscription.customerId ?? billing.customerId,
  };

  if (PAYMENT_DONE.has(notice.type)) {
    if (billing.status !== 'paga') return null;
    if (billing.amountCents < PRO_PRICES[subscription.cycle]) return null;
    const to = endOfDay(addCycle(billing.dueDate, subscription.cycle));
    return {
      ...base,
      change: {
        plan: 'pro',
        status: 'ativa',
        paidUntil: to,
        nextChargeAt: to,
        cycle: subscription.cycle,
        paymentMethod: billing.method,
        cardLast4: billing.method === 'cartao' ? billing.cardLast4 : null,
        pendingChargeId: null,
      },
    };
  }

  if (PAYMENT_OVERDUE.has(notice.type)) {
    if (billing.status === 'paga' || billing.status === 'estornada') return null;
    return { ...base, change: { status: 'atrasada', pendingChargeId: billing.id } };
  }

  // PAYMENT_CREATED: only the open Pix matters (the screen shows the code).
  if (billing.method !== 'pix' || billing.status !== 'pendente') return null;
  return { ...base, change: { pendingChargeId: billing.id } };
}

export type NoticeResult = EventResult | 'ignorado';

/** From the notice to the subscription: checks the API and applies only once. */
export async function processNotice(
  notice: GatewayNotice,
  gateway: BillingGateway,
  billing: BillingRepository,
): Promise<NoticeResult> {
  const event = await eventFromNotice(notice, gateway);
  if (!event) return 'ignorado';
  return billing.applyEvent(event);
}

/**
 * The owner is going to subscribe to Pro: creates the payment page at the gateway and stores the
 * checkout so the webhook finds the company. Returns the page address. The
 * database checks the owner and the used trial again (OB003, OB004); if it refuses,
 * the created page just expires unused.
 */
export async function openCheckout(
  data: Pick<Data, 'forCompany'>,
  context: CompanyContext,
  gateway: BillingGateway,
  request: { cycle: ProBillingCycle; withTrial: boolean; origin: string },
  now: Date = new Date(),
): Promise<string> {
  return data.forCompany(context, async (repos) => {
    if (!canChangePlan(await repos.members.myRole())) throw new OnlyOwnerChangesPlan();
    const subscription = await repos.subscription.forCompany();
    const billing = await repos.subscription.billing();
    if (request.withTrial && (subscription.trialEndsAt !== null || subscription.plan === 'pro')) {
      throw new TrialAlreadyUsed();
    }
    if (!canOpenCheckout(subscription, billing, now)) {
      throw new SubscriptionInOtherStatus();
    }
    const created = await gateway.createCheckout(
      checkoutRequest(
        request.cycle,
        request.withTrial,
        request.origin,
        now,
        firstChargeDate(subscription, now),
      ),
    );
    await repos.subscription.startCheckout(gateway.name, created.id, request.withTrial);
    return created.link;
  });
}

/**
 * May go to the payment page: on Free, with Pro canceled, or during the Pro trial when there is
 * no live subscription at the gateway yet (or it is the old Pix trial). With Pro up to date or
 * overdue, or a subscription already created in the trial, no: it would open a second one.
 */
export function canOpenCheckout(
  a: Subscription,
  billing: { paymentMethod: PaymentMethod | null; gatewaySubscriptionId: string | null },
  now: Date,
): boolean {
  if (a.plan !== 'pro' || currentPlan(a, now) === 'free') return true;
  if (a.status === 'cancelada') return true;
  return a.status === 'teste' && billing.gatewaySubscriptionId === null;
}

/**
 * The owner cancels Pro: ends the subscription at the gateway and then marks it in the
 * database. In that order, if the gateway fails nothing changes and the person tries again;
 * if the database fails afterwards, the gateway notice (subscription removed) finishes the
 * cancellation. Returns until when Pro holds.
 */
export async function cancelPro(
  data: Pick<Data, 'forCompany'>,
  context: CompanyContext,
  gateway: BillingGateway,
): Promise<Date> {
  return data.forCompany(context, async (repos) => {
    if (!canChangePlan(await repos.members.myRole())) throw new OnlyOwnerChangesPlan();
    const subscription = await repos.subscription.forCompany();
    if (subscription.plan !== 'pro' || !CANCELLING_STATUSES.has(subscription.status)) {
      throw new SubscriptionInOtherStatus();
    }
    const { gatewaySubscriptionId: gatewaySubscriptionId } = await repos.subscription.billing();
    if (gatewaySubscriptionId) await gateway.cancelSubscription(gatewaySubscriptionId);
    return repos.subscription.cancel();
  });
}

const CANCELLING_STATUSES = new Set<Subscription['status']>(['teste', 'ativa', 'atrasada']);

/**
 * Where "Pagar agora" goes (issue 205): the Asaas page of the open charge, whether it
 * is Pix or card. With no open charge or no link, the checkout screen.
 */
export function payNowTarget(
  charge: Pick<GatewayCharge, 'status' | 'removed' | 'invoiceUrl'> | null,
): string {
  const open =
    charge !== null && !charge.removed && (charge.status === 'pendente' || charge.status === 'atrasada');
  return open && charge.invoiceUrl ? charge.invoiceUrl : '/plano/continuar';
}

/**
 * The owner pays by Pix (issue 233): the server creates the customer and the subscription at the
 * gateway, stores only their ids and returns the page of the first charge, where the person pays.
 * The payer data goes only to the gateway. The first charge is the day after the trial ends, or
 * today when there is no trial running.
 */
export async function openPixSubscription(
  data: Pick<Data, 'forCompany'>,
  context: CompanyContext,
  gateway: BillingGateway,
  request: { cycle: ProBillingCycle; payer: PixPayer },
  now: Date = new Date(),
): Promise<string> {
  return data.forCompany(context, async (repos) => {
    if (!canChangePlan(await repos.members.myRole())) throw new OnlyOwnerChangesPlan();
    const subscription = await repos.subscription.forCompany();
    const billing = await repos.subscription.billing();
    if (!canOpenCheckout(subscription, billing, now)) throw new SubscriptionInOtherStatus();
    const created = await gateway.createPixSubscription({
      payer: request.payer,
      cycle: request.cycle,
      amountCents: PRO_PRICES[request.cycle],
      firstChargeDate: firstChargeDate(subscription, now),
    });
    await repos.subscription.linkPixSubscription(
      gateway.name,
      created.customerId,
      created.subscriptionId,
      request.cycle,
    );
    return created.firstInvoiceUrl;
  });
}
