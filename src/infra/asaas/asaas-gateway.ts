import 'server-only';
import { z } from 'zod';
import {
  GatewayUnavailable,
  type GatewaySubscription,
  type GatewayCharge,
  type BillingGateway,
  type GatewayChargeStatus,
} from '@/domain/billing';
import type { ProBillingCycle, PaymentMethod } from '@/domain/entities';
import { billing } from '@/i18n/pt-BR/billing';
import { ITEM_IMAGE_BASE64 } from './item-image';

/**
 * Adapter for the BillingGateway port on Asaas (#79). Sandbox only: the address is
 * fixed here, and a production key does not even authenticate against it. No real
 * billing until Héber decides.
 *
 * The key comes from the environment (ASAAS_API_KEY) and goes only in the
 * access_token header. No Asaas response is logged: they carry customer data.
 */
export const SANDBOX_BASE = 'https://api-sandbox.asaas.com/v3';

/** Only what is needed from fetch, so tests can swap it. */
export type Fetch = (url: string, init: RequestInit) => Promise<Response>;

const TIMEOUT_MS = 10_000;
const ID = /^[A-Za-z0-9_-]{1,200}$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}/;

const CYCLES: Record<string, ProBillingCycle> = { MONTHLY: 'mensal', YEARLY: 'anual' };
const METHODS: Record<string, PaymentMethod> = { CREDIT_CARD: 'cartao', PIX: 'pix' };
const TO_ASAAS: Record<PaymentMethod, string> = { cartao: 'CREDIT_CARD', pix: 'PIX' };

function chargeStatus(status: string): GatewayChargeStatus {
  if (['RECEIVED', 'CONFIRMED', 'RECEIVED_IN_CASH'].includes(status)) return 'paga';
  if (['PENDING', 'AWAITING_RISK_ANALYSIS'].includes(status)) return 'pendente';
  if (status === 'OVERDUE') return 'atrasada';
  if (status.startsWith('REFUND') || status.startsWith('CHARGEBACK')) return 'estornada';
  return 'outra';
}

const text = z.string().min(1).max(200);
const optional = text.nullish().transform((v) => v ?? null);
const day = z
  .string()
  .regex(DATE_PATTERN)
  .transform((v) => v.slice(0, 10));

function toAsaas(v: string): boolean {
  const u = new URL(v);
  return u.protocol === 'https:' && (u.hostname === 'asaas.com' || u.hostname.endsWith('.asaas.com'));
}

const asaasLink = z.string().url().refine(toAsaas, 'link fora do domínio do Asaas');

const createdCheckout = z.object({ id: text, link: asaasLink });

const subscription = z.object({
  id: text,
  customer: optional,
  checkoutSession: optional,
  cycle: z.string(),
  value: z.number().nonnegative(),
  billingType: z.string().nullish(),
  dateCreated: day.nullish(),
  nextDueDate: day.nullish(),
  status: z.string(),
  deleted: z.boolean().nullish(),
});

const charge = z.object({
  id: text,
  subscription: optional,
  checkoutSession: optional,
  customer: optional,
  value: z.number().nonnegative(),
  billingType: z.string().nullish(),
  status: z.string(),
  dueDate: day,
  deleted: z.boolean().nullish(),
  creditCard: z.object({ creditCardNumber: z.string().nullish() }).nullish(),
  invoiceUrl: z.string().nullish(),
});

const createdCustomer = z.object({ id: text });
const createdSubscription = z.object({ id: text });
const subscriptionPayments = z.object({
  data: z.array(z.object({ invoiceUrl: z.string().nullish() })),
});

const cents = (reais: number) => Math.round(reais * 100);

export function createAsaasGateway(key: string, find: Fetch = fetch): BillingGateway {
  async function call(method: string, path: string, body?: unknown): Promise<unknown | null> {
    let response: Response;
    try {
      response = await find(`${SANDBOX_BASE}${path}`, {
        method: method,
        headers: {
          access_token: key,
          'Content-Type': 'application/json',
          'User-Agent': 'obramed',
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT_MS),
        cache: 'no-store',
      });
    } catch {
      throw new GatewayUnavailable('sem resposta');
    }
    if (response.status === 404) return null;
    if (!response.ok) throw new GatewayUnavailable(`HTTP ${response.status}`);
    try {
      return await response.json();
    } catch {
      throw new GatewayUnavailable('resposta inválida');
    }
  }

  function parse<T>(schema: z.ZodType<T>, value: unknown): T {
    const parsed = schema.safeParse(value);
    if (!parsed.success) throw new GatewayUnavailable('resposta fora do formato');
    return parsed.data;
  }

  async function findCharge(id: string): Promise<GatewayCharge | null> {
    if (!ID.test(id)) return null;
    const body = await call('GET', `/payments/${id}`);
    if (body === null) return null;
    const c = parse(charge, body);
    const last4 = c.creditCard?.creditCardNumber?.slice(-4) ?? null;
    return {
      id: c.id,
      subscriptionId: c.subscription,
      checkoutId: c.checkoutSession,
      customerId: c.customer,
      amountCents: cents(c.value),
      method: METHODS[c.billingType ?? ''] ?? null,
      status: chargeStatus(c.status),
      dueDate: c.dueDate,
      cardLast4: last4 && /^\d{4}$/.test(last4) ? last4 : null,
      invoiceUrl: c.invoiceUrl && asaasLink.safeParse(c.invoiceUrl).success ? c.invoiceUrl : null,
      removed: c.deleted === true,
    };
  }

  return {
    name: 'asaas',

    async createCheckout(request) {
      const body = await call('POST', '/checkouts', {
        billingTypes: request.methods.map((f) => TO_ASAAS[f]),
        chargeTypes: ['RECURRENT'],
        minutesToExpire: 60,
        callback: {
          successUrl: request.returnUrls.success,
          cancelUrl: request.returnUrls.cancelled,
          expiredUrl: request.returnUrls.expired,
        },
        items: [
          {
            name: billing.checkoutItem.name,
            description:
              request.cycle === 'anual' ? billing.checkoutItem.yearly : billing.checkoutItem.monthly,
            imageBase64: ITEM_IMAGE_BASE64,
            quantity: 1,
            value: request.amountCents / 100,
          },
        ],
        subscription: {
          cycle: request.cycle === 'anual' ? 'YEARLY' : 'MONTHLY',
          nextDueDate: request.firstChargeDate,
        },
      });
      if (body === null) throw new GatewayUnavailable('HTTP 404');
      return parse(createdCheckout, body);
    },

    async createPixSubscription(request) {
      const customerBody = await call('POST', '/customers', {
        name: request.payer.name,
        cpfCnpj: request.payer.document,
        email: request.payer.email,
        notificationDisabled: true,
      });
      if (customerBody === null) throw new GatewayUnavailable('HTTP 404');
      const customer = parse(createdCustomer, customerBody);

      const subscriptionBody = await call('POST', '/subscriptions', {
        customer: customer.id,
        billingType: 'PIX',
        cycle: request.cycle === 'anual' ? 'YEARLY' : 'MONTHLY',
        value: request.amountCents / 100,
        nextDueDate: request.firstChargeDate,
        description: request.cycle === 'anual' ? billing.checkoutItem.yearly : billing.checkoutItem.monthly,
      });
      if (subscriptionBody === null) throw new GatewayUnavailable('HTTP 404');
      const created = parse(createdSubscription, subscriptionBody);
      if (!ID.test(created.id)) throw new GatewayUnavailable('resposta fora do formato');

      const paymentsBody = await call('GET', `/subscriptions/${created.id}/payments`);
      if (paymentsBody === null) throw new GatewayUnavailable('HTTP 404');
      const first = parse(subscriptionPayments, paymentsBody).data[0];
      const link = asaasLink.safeParse(first?.invoiceUrl);
      if (!link.success) throw new GatewayUnavailable('resposta fora do formato');
      return { customerId: customer.id, subscriptionId: created.id, firstInvoiceUrl: link.data };
    },

    async findSubscription(id): Promise<GatewaySubscription | null> {
      if (!ID.test(id)) return null;
      const body = await call('GET', `/subscriptions/${id}`);
      if (body === null) return null;
      const a = parse(subscription, body);
      return {
        id: a.id,
        customerId: a.customer,
        checkoutId: a.checkoutSession,
        cycle: CYCLES[a.cycle] ?? null,
        amountCents: cents(a.value),
        method: METHODS[a.billingType ?? ''] ?? null,
        createdOn: a.dateCreated ?? null,
        nextChargeDate: a.nextDueDate ?? null,
        active: a.status === 'ACTIVE' && a.deleted !== true,
      };
    },

    findCharge: findCharge,

    async cancelSubscription(id) {
      if (!ID.test(id)) throw new GatewayUnavailable('assinatura inválida');
      // 404: it no longer exists on Asaas, so there is nothing to charge.
      await call('DELETE', `/subscriptions/${id}`);
    },
  };
}
