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
import { IMAGEM_DO_ITEM_BASE64 } from './item-image';

/**
 * Adaptador da porta GatewayDeCobranca no Asaas (#79). Só o sandbox: o
 * endereço é fixo aqui, e uma chave de produção nem autentica nele. Nada de
 * cobrança real até o Héber decidir.
 *
 * A chave vem do ambiente (ASAAS_API_KEY) e vai só no cabeçalho access_token.
 * Nenhuma resposta do Asaas é gravada em log: elas trazem dados do cliente.
 */
export const BASE_DO_SANDBOX = 'https://api-sandbox.asaas.com/v3';

/** Só o necessário de fetch, para os testes trocarem. */
export type Buscar = (url: string, init: RequestInit) => Promise<Response>;

const ESPERA_MS = 10_000;
const ID = /^[A-Za-z0-9_-]{1,200}$/;
const DATA = /^\d{4}-\d{2}-\d{2}/;

const CICLOS: Record<string, ProBillingCycle> = { MONTHLY: 'mensal', YEARLY: 'anual' };
const FORMAS: Record<string, PaymentMethod> = { CREDIT_CARD: 'cartao', PIX: 'pix' };
const PARA_O_ASAAS: Record<PaymentMethod, string> = { cartao: 'CREDIT_CARD', pix: 'PIX' };

function situacaoDaCobranca(status: string): GatewayChargeStatus {
  if (['RECEIVED', 'CONFIRMED', 'RECEIVED_IN_CASH'].includes(status)) return 'paga';
  if (['PENDING', 'AWAITING_RISK_ANALYSIS'].includes(status)) return 'pendente';
  if (status === 'OVERDUE') return 'atrasada';
  if (status.startsWith('REFUND') || status.startsWith('CHARGEBACK')) return 'estornada';
  return 'outra';
}

const texto = z.string().min(1).max(200);
const opcional = texto.nullish().transform((v) => v ?? null);
const dia = z
  .string()
  .regex(DATA)
  .transform((v) => v.slice(0, 10));

function noAsaas(v: string): boolean {
  const u = new URL(v);
  return u.protocol === 'https:' && (u.hostname === 'asaas.com' || u.hostname.endsWith('.asaas.com'));
}

const linkDoAsaas = z.string().url().refine(noAsaas, 'link fora do domínio do Asaas');

const checkoutCriado = z.object({ id: texto, link: linkDoAsaas });

const assinatura = z.object({
  id: texto,
  customer: opcional,
  checkoutSession: opcional,
  cycle: z.string(),
  value: z.number().nonnegative(),
  billingType: z.string().nullish(),
  dateCreated: dia.nullish(),
  nextDueDate: dia.nullish(),
  status: z.string(),
  deleted: z.boolean().nullish(),
});

const cobranca = z.object({
  id: texto,
  subscription: opcional,
  checkoutSession: opcional,
  customer: opcional,
  value: z.number().nonnegative(),
  billingType: z.string().nullish(),
  status: z.string(),
  dueDate: dia,
  deleted: z.boolean().nullish(),
  creditCard: z.object({ creditCardNumber: z.string().nullish() }).nullish(),
  invoiceUrl: z.string().nullish(),
});

const pix = z.object({
  encodedImage: z.string().min(1),
  payload: z.string().min(1).max(2000),
  expirationDate: z.string().nullish(),
});

const centavos = (reais: number) => Math.round(reais * 100);

export function criarGatewayAsaas(chave: string, buscar: Buscar = fetch): BillingGateway {
  async function chamar(metodo: string, caminho: string, corpo?: unknown): Promise<unknown | null> {
    let resposta: Response;
    try {
      resposta = await buscar(`${BASE_DO_SANDBOX}${caminho}`, {
        method: metodo,
        headers: {
          access_token: chave,
          'Content-Type': 'application/json',
          'User-Agent': 'obramed',
        },
        body: corpo === undefined ? undefined : JSON.stringify(corpo),
        signal: AbortSignal.timeout(ESPERA_MS),
        cache: 'no-store',
      });
    } catch {
      throw new GatewayUnavailable('sem resposta');
    }
    if (resposta.status === 404) return null;
    if (!resposta.ok) throw new GatewayUnavailable(`HTTP ${resposta.status}`);
    try {
      return await resposta.json();
    } catch {
      throw new GatewayUnavailable('resposta inválida');
    }
  }

  function ler<T>(esquema: z.ZodType<T>, valor: unknown): T {
    const lido = esquema.safeParse(valor);
    if (!lido.success) throw new GatewayUnavailable('resposta fora do formato');
    return lido.data;
  }

  async function buscarCobranca(id: string): Promise<GatewayCharge | null> {
    if (!ID.test(id)) return null;
    const corpo = await chamar('GET', `/payments/${id}`);
    if (corpo === null) return null;
    const c = ler(cobranca, corpo);
    const final = c.creditCard?.creditCardNumber?.slice(-4) ?? null;
    return {
      id: c.id,
      subscriptionId: c.subscription,
      checkoutId: c.checkoutSession,
      customerId: c.customer,
      amountCents: centavos(c.value),
      method: FORMAS[c.billingType ?? ''] ?? null,
      status: situacaoDaCobranca(c.status),
      dueDate: c.dueDate,
      cardLast4: final && /^\d{4}$/.test(final) ? final : null,
      invoiceUrl: c.invoiceUrl && linkDoAsaas.safeParse(c.invoiceUrl).success ? c.invoiceUrl : null,
      removed: c.deleted === true,
    };
  }

  return {
    name: 'asaas',

    async createCheckout(pedido) {
      const corpo = await chamar('POST', '/checkouts', {
        billingTypes: pedido.methods.map((f) => PARA_O_ASAAS[f]),
        chargeTypes: ['RECURRENT'],
        minutesToExpire: 60,
        callback: {
          successUrl: pedido.returnUrls.success,
          cancelUrl: pedido.returnUrls.cancelled,
          expiredUrl: pedido.returnUrls.expired,
        },
        items: [
          {
            name: billing.checkoutItem.name,
            description:
              pedido.cycle === 'anual' ? billing.checkoutItem.yearly : billing.checkoutItem.monthly,
            imageBase64: IMAGEM_DO_ITEM_BASE64,
            quantity: 1,
            value: pedido.amountCents / 100,
          },
        ],
        subscription: {
          cycle: pedido.cycle === 'anual' ? 'YEARLY' : 'MONTHLY',
          nextDueDate: pedido.firstChargeDate,
        },
      });
      if (corpo === null) throw new GatewayUnavailable('HTTP 404');
      return ler(checkoutCriado, corpo);
    },

    async findSubscription(id): Promise<GatewaySubscription | null> {
      if (!ID.test(id)) return null;
      const corpo = await chamar('GET', `/subscriptions/${id}`);
      if (corpo === null) return null;
      const a = ler(assinatura, corpo);
      return {
        id: a.id,
        customerId: a.customer,
        checkoutId: a.checkoutSession,
        cycle: CICLOS[a.cycle] ?? null,
        amountCents: centavos(a.value),
        method: FORMAS[a.billingType ?? ''] ?? null,
        createdOn: a.dateCreated ?? null,
        nextChargeDate: a.nextDueDate ?? null,
        active: a.status === 'ACTIVE' && a.deleted !== true,
      };
    },

    findCharge: buscarCobranca,

    async chargePix(id) {
      const c = await buscarCobranca(id);
      if (!c || c.removed || c.method !== 'pix' || c.status === 'paga' || c.status === 'estornada') {
        return null;
      }
      const corpo = await chamar('GET', `/payments/${id}/pixQrCode`);
      if (corpo === null) return null;
      const p = ler(pix, corpo);
      const expira = p.expirationDate ? new Date(`${p.expirationDate.replace(' ', 'T')}-03:00`) : null;
      return {
        copyPaste: p.payload,
        qrCodePngBase64: p.encodedImage,
        expiresAt: expira && !Number.isNaN(expira.getTime()) ? expira : null,
      };
    },

    async cancelSubscription(id) {
      if (!ID.test(id)) throw new GatewayUnavailable('assinatura inválida');
      // 404: já não existe no Asaas, então não há o que cobrar.
      await chamar('DELETE', `/subscriptions/${id}`);
    },
  };
}
