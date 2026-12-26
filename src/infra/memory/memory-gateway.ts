import type {
  GatewaySubscription,
  GatewayCharge,
  BillingGateway,
  CheckoutRequest,
  PixSubscriptionRequest,
} from '@/domain/billing';
import { GatewayUnavailable } from '@/domain/billing';

/**
 * In-memory billing gateway (#79), for tests. It plays the role of Asaas: it keeps
 * the payment pages that were requested and lets the test build subscriptions and
 * charges as if the person had paid there.
 */
export interface MemoryGateway extends BillingGateway {
  readonly checkouts: Map<string, CheckoutRequest>;
  readonly pixSubscriptions: Map<string, PixSubscriptionRequest>;
  readonly subscriptions: Map<string, GatewaySubscription>;
  readonly charges: Map<string, GatewayCharge>;
  readonly canceled: string[];
  /** Next calls fail as if the gateway were down. */
  down: boolean;
}

export function createMemoryGateway(): MemoryGateway {
  let n = 0;
  const g: MemoryGateway = {
    name: 'asaas',
    checkouts: new Map(),
    pixSubscriptions: new Map(),
    subscriptions: new Map(),
    charges: new Map(),
    canceled: [],
    down: false,

    async createCheckout(request) {
      if (g.down) throw new GatewayUnavailable('fora do ar');
      const id = `chk_memoria_${++n}`;
      g.checkouts.set(id, structuredClone(request));
      return { id, link: `https://sandbox.asaas.com/checkoutSession/show?id=${id}` };
    },

    async createPixSubscription(request) {
      if (g.down) throw new GatewayUnavailable('fora do ar');
      const subscriptionId = `sub_memoria_${++n}`;
      g.pixSubscriptions.set(subscriptionId, structuredClone(request));
      return {
        customerId: `cus_memoria_${n}`,
        subscriptionId,
        firstInvoiceUrl: `https://sandbox.asaas.com/i/${subscriptionId}`,
      };
    },

    async findSubscription(id) {
      if (g.down) throw new GatewayUnavailable('fora do ar');
      const a = g.subscriptions.get(id);
      return a ? { ...a } : null;
    },

    async findCharge(id) {
      if (g.down) throw new GatewayUnavailable('fora do ar');
      const c = g.charges.get(id);
      return c ? { ...c } : null;
    },

    async cancelSubscription(id) {
      if (g.down) throw new GatewayUnavailable('fora do ar');
      const a = g.subscriptions.get(id);
      if (a) a.active = false;
      g.canceled.push(id);
    },
  };
  return g;
}
