import 'server-only';
import { z } from 'zod';
import {
  GatewayIndisponivel,
  type AssinaturaNoGateway,
  type CobrancaNoGateway,
  type GatewayDeCobranca,
  type SituacaoDaCobrancaNoGateway,
} from '@/domain/billing';
import type { CicloDoPro, FormaDePagamento } from '@/domain/entities';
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

const CICLOS: Record<string, CicloDoPro> = { MONTHLY: 'mensal', YEARLY: 'anual' };
const FORMAS: Record<string, FormaDePagamento> = { CREDIT_CARD: 'cartao', PIX: 'pix' };
const PARA_O_ASAAS: Record<FormaDePagamento, string> = { cartao: 'CREDIT_CARD', pix: 'PIX' };

function situacaoDaCobranca(status: string): SituacaoDaCobrancaNoGateway {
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

export function criarGatewayAsaas(chave: string, buscar: Buscar = fetch): GatewayDeCobranca {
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
      throw new GatewayIndisponivel('sem resposta');
    }
    if (resposta.status === 404) return null;
    if (!resposta.ok) throw new GatewayIndisponivel(`HTTP ${resposta.status}`);
    try {
      return await resposta.json();
    } catch {
      throw new GatewayIndisponivel('resposta inválida');
    }
  }

  function ler<T>(esquema: z.ZodType<T>, valor: unknown): T {
    const lido = esquema.safeParse(valor);
    if (!lido.success) throw new GatewayIndisponivel('resposta fora do formato');
    return lido.data;
  }

  async function buscarCobranca(id: string): Promise<CobrancaNoGateway | null> {
    if (!ID.test(id)) return null;
    const corpo = await chamar('GET', `/payments/${id}`);
    if (corpo === null) return null;
    const c = ler(cobranca, corpo);
    const final = c.creditCard?.creditCardNumber?.slice(-4) ?? null;
    return {
      id: c.id,
      assinaturaId: c.subscription,
      checkoutId: c.checkoutSession,
      clienteId: c.customer,
      valorEmCentavos: centavos(c.value),
      forma: FORMAS[c.billingType ?? ''] ?? null,
      situacao: situacaoDaCobranca(c.status),
      vencimento: c.dueDate,
      finalDoCartao: final && /^\d{4}$/.test(final) ? final : null,
      linkDaFatura: c.invoiceUrl && linkDoAsaas.safeParse(c.invoiceUrl).success ? c.invoiceUrl : null,
      removida: c.deleted === true,
    };
  }

  return {
    nome: 'asaas',

    async criarCheckout(pedido) {
      const corpo = await chamar('POST', '/checkouts', {
        billingTypes: pedido.formas.map((f) => PARA_O_ASAAS[f]),
        chargeTypes: ['RECURRENT'],
        minutesToExpire: 60,
        callback: {
          successUrl: pedido.voltas.sucesso,
          cancelUrl: pedido.voltas.cancelado,
          expiredUrl: pedido.voltas.expirado,
        },
        items: [
          {
            name: billing.checkoutItem.name,
            description:
              pedido.ciclo === 'anual' ? billing.checkoutItem.yearly : billing.checkoutItem.monthly,
            imageBase64: IMAGEM_DO_ITEM_BASE64,
            quantity: 1,
            value: pedido.valorEmCentavos / 100,
          },
        ],
        subscription: {
          cycle: pedido.ciclo === 'anual' ? 'YEARLY' : 'MONTHLY',
          nextDueDate: pedido.primeiraCobranca,
        },
      });
      if (corpo === null) throw new GatewayIndisponivel('HTTP 404');
      return ler(checkoutCriado, corpo);
    },

    async buscarAssinatura(id): Promise<AssinaturaNoGateway | null> {
      if (!ID.test(id)) return null;
      const corpo = await chamar('GET', `/subscriptions/${id}`);
      if (corpo === null) return null;
      const a = ler(assinatura, corpo);
      return {
        id: a.id,
        clienteId: a.customer,
        checkoutId: a.checkoutSession,
        ciclo: CICLOS[a.cycle] ?? null,
        valorEmCentavos: centavos(a.value),
        forma: FORMAS[a.billingType ?? ''] ?? null,
        criadaEm: a.dateCreated ?? null,
        proximaCobranca: a.nextDueDate ?? null,
        ativa: a.status === 'ACTIVE' && a.deleted !== true,
      };
    },

    buscarCobranca,

    async pixDaCobranca(id) {
      const c = await buscarCobranca(id);
      if (!c || c.removida || c.forma !== 'pix' || c.situacao === 'paga' || c.situacao === 'estornada') {
        return null;
      }
      const corpo = await chamar('GET', `/payments/${id}/pixQrCode`);
      if (corpo === null) return null;
      const p = ler(pix, corpo);
      const expira = p.expirationDate ? new Date(`${p.expirationDate.replace(' ', 'T')}-03:00`) : null;
      return {
        copiaECola: p.payload,
        imagemPngBase64: p.encodedImage,
        expiraEm: expira && !Number.isNaN(expira.getTime()) ? expira : null,
      };
    },

    async cancelarAssinatura(id) {
      if (!ID.test(id)) throw new GatewayIndisponivel('assinatura inválida');
      // 404: já não existe no Asaas, então não há o que cobrar.
      await chamar('DELETE', `/subscriptions/${id}`);
    },
  };
}
