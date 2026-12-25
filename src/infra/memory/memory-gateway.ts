import type {
  GatewaySubscription,
  GatewayCharge,
  BillingGateway,
  CheckoutRequest,
  ChargePix,
} from '@/domain/billing';
import { GatewayUnavailable } from '@/domain/billing';

/**
 * Gateway de cobrança em memória (#79), para os testes. Faz o papel do Asaas:
 * guarda as páginas de pagamento pedidas e deixa o teste montar assinaturas e
 * cobranças como se a pessoa tivesse pago lá.
 */
export interface GatewayEmMemoria extends BillingGateway {
  readonly checkouts: Map<string, CheckoutRequest>;
  readonly assinaturas: Map<string, GatewaySubscription>;
  readonly cobrancas: Map<string, GatewayCharge>;
  readonly pix: Map<string, ChargePix>;
  readonly canceladas: string[];
  /** Próximas chamadas falham como se o gateway estivesse fora do ar. */
  foraDoAr: boolean;
}

export function criarGatewayEmMemoria(): GatewayEmMemoria {
  let n = 0;
  const g: GatewayEmMemoria = {
    name: 'asaas',
    checkouts: new Map(),
    assinaturas: new Map(),
    cobrancas: new Map(),
    pix: new Map(),
    canceladas: [],
    foraDoAr: false,

    async createCheckout(pedido) {
      if (g.foraDoAr) throw new GatewayUnavailable('fora do ar');
      const id = `chk_memoria_${++n}`;
      g.checkouts.set(id, structuredClone(pedido));
      return { id, link: `https://sandbox.asaas.com/checkoutSession/show?id=${id}` };
    },

    async findSubscription(id) {
      if (g.foraDoAr) throw new GatewayUnavailable('fora do ar');
      const a = g.assinaturas.get(id);
      return a ? { ...a } : null;
    },

    async findCharge(id) {
      if (g.foraDoAr) throw new GatewayUnavailable('fora do ar');
      const c = g.cobrancas.get(id);
      return c ? { ...c } : null;
    },

    async chargePix(id) {
      if (g.foraDoAr) throw new GatewayUnavailable('fora do ar');
      const c = g.cobrancas.get(id);
      if (!c || c.method !== 'pix' || c.status === 'paga') return null;
      return g.pix.get(id) ?? null;
    },

    async cancelSubscription(id) {
      if (g.foraDoAr) throw new GatewayUnavailable('fora do ar');
      const a = g.assinaturas.get(id);
      if (a) a.active = false;
      g.canceladas.push(id);
    },
  };
  return g;
}
