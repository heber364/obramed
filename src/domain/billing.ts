import type { ProBillingCycle, PaymentMethod } from './entities';

/**
 * Port for the Pro billing gateway (#79). Today it is the Asaas sandbox; in tests
 * and in development without a key, an in-memory adapter. Switching gateway
 * means writing another adapter for this port.
 *
 * The port never receives or returns a card number: the card is typed on the
 * gateway page, and only the last 4 digits come back.
 */
export interface BillingGateway {
  /** Name stored on the subscription and on events, such as 'asaas'. */
  readonly name: string;
  /** Gateway payment page to subscribe to Pro. */
  createCheckout(request: CheckoutRequest): Promise<CreatedCheckout>;
  /** null if it does not exist at the gateway. */
  findSubscription(id: string): Promise<GatewaySubscription | null>;
  /** null if it does not exist at the gateway. */
  findCharge(id: string): Promise<GatewayCharge | null>;
  /** The Pix of an open charge. null if it is not Pix or is already paid. */
  chargePix(id: string): Promise<ChargePix | null>;
  /** Ends the subscription at the gateway: nothing else is charged. */
  cancelSubscription(id: string): Promise<void>;
}

export interface CheckoutRequest {
  cycle: ProBillingCycle;
  amountCents: number;
  methods: PaymentMethod[];
  /** Day of the first charge (YYYY-MM-DD): today, or the end of the trial. */
  firstChargeDate: string;
  /** Where the gateway sends the person back to. */
  returnUrls: { success: string; cancelled: string; expired: string };
}

export interface CreatedCheckout {
  id: string;
  /** Payment page address, on the gateway's domain. */
  link: string;
}

export interface GatewaySubscription {
  id: string;
  customerId: string | null;
  checkoutId: string | null;
  cycle: ProBillingCycle | null;
  amountCents: number;
  method: PaymentMethod | null;
  /** YYYY-MM-DD. */
  createdOn: string | null;
  /** YYYY-MM-DD. */
  nextChargeDate: string | null;
  active: boolean;
}

export type GatewayChargeStatus = 'pendente' | 'paga' | 'atrasada' | 'estornada' | 'outra';

export interface GatewayCharge {
  id: string;
  subscriptionId: string | null;
  checkoutId: string | null;
  customerId: string | null;
  amountCents: number;
  method: PaymentMethod | null;
  status: GatewayChargeStatus;
  /** YYYY-MM-DD. */
  dueDate: string;
  cardLast4: string | null;
  /** Gateway page to pay this charge (Pix or card), on its own domain. */
  invoiceUrl: string | null;
  removed: boolean;
}

export interface ChargePix {
  copyPaste: string;
  /** PNG in base64, without the data: prefix. */
  qrCodePngBase64: string;
  expiresAt: Date | null;
}

/** The gateway answered with an error or did not answer. The webhook asks for a resend. */
export class GatewayUnavailable extends Error {
  constructor(reason: string) {
    super(`gateway de cobrança indisponível: ${reason}`);
    this.name = 'GatewayIndisponivel';
  }
}
