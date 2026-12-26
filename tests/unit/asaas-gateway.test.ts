import { describe, expect, it } from 'vitest';
import { GatewayUnavailable } from '@/domain/billing';
import { SANDBOX_BASE, createAsaasGateway, type Fetch } from '@/infra/asaas/asaas-gateway';

// Fake key: the adapter only passes it along in the header.
const KEY = 'chave-de-teste';

function fake(responses: Record<string, { status?: number; body?: unknown }>) {
  const calls: { url: string; init: RequestInit }[] = [];
  const search: Fetch = async (url, init) => {
    calls.push({ url, init });
    const key = `${init.method} ${url.replace(SANDBOX_BASE, '')}`;
    const r = responses[key];
    if (!r) return new Response('{}', { status: 404 });
    return new Response(JSON.stringify(r.body ?? {}), { status: r.status ?? 200 });
  };
  return { search, calls };
}

const request = {
  cycle: 'anual' as const,
  amountCents: 79900,
  methods: ['cartao' as const, 'pix' as const],
  firstChargeDate: '2026-12-18',
  returnUrls: {
    success: 'https://obramed.teste/plano/retorno?pagamento=feito',
    cancelled: 'https://obramed.teste/plano/retorno?pagamento=cancelado',
    expired: 'https://obramed.teste/plano/retorno?pagamento=expirado',
  },
};

describe('Asaas sandbox gateway (issue 79)', () => {
  it('creates the recurring checkout in the sandbox, with the key only in the header', async () => {
    const { search, calls } = fake({
      'POST /checkouts': {
        body: { id: 'chk_1', link: 'https://sandbox.asaas.com/checkoutSession/show?id=chk_1' },
      },
    });
    const created = await createAsaasGateway(KEY, search).createCheckout(request);
    expect(created).toEqual({ id: 'chk_1', link: 'https://sandbox.asaas.com/checkoutSession/show?id=chk_1' });
    const { url, init } = calls[0]!;
    expect(url).toBe('https://api-sandbox.asaas.com/v3/checkouts');
    expect((init.headers as Record<string, string>).access_token).toBe(KEY);
    const body = JSON.parse(init.body as string);
    expect(body).toMatchObject({
      billingTypes: ['CREDIT_CARD', 'PIX'],
      chargeTypes: ['RECURRENT'],
      callback: { successUrl: request.returnUrls.success, cancelUrl: request.returnUrls.cancelled },
      subscription: { cycle: 'YEARLY', nextDueDate: '2026-12-18' },
      items: [{ name: 'OBRAMED Pro', quantity: 1, value: 799 }],
    });
    expect(body.items[0].imageBase64.length).toBeGreaterThan(100);
    expect(init.body).not.toContain(KEY);
  });

  it('refuses a payment link outside the Asaas domain', async () => {
    const { search } = fake({
      'POST /checkouts': { body: { id: 'chk_1', link: 'https://asaas.com.exemplo.invalid/pagar' } },
    });
    await expect(createAsaasGateway(KEY, search).createCheckout(request)).rejects.toBeInstanceOf(
      GatewayUnavailable,
    );
  });

  it('reads the subscription and the charge in the port format', async () => {
    const { search } = fake({
      'GET /subscriptions/sub_1': {
        body: {
          id: 'sub_1',
          customer: 'cus_1',
          checkoutSession: 'chk_1',
          cycle: 'MONTHLY',
          value: 79.9,
          billingType: 'CREDIT_CARD',
          dateCreated: '2026-12-18',
          nextDueDate: '2027-01-01',
          status: 'ACTIVE',
          deleted: false,
        },
      },
      'GET /payments/pay_1': {
        body: {
          id: 'pay_1',
          subscription: 'sub_1',
          customer: 'cus_1',
          value: 79.9,
          billingType: 'CREDIT_CARD',
          status: 'CONFIRMED',
          dueDate: '2027-01-01',
          deleted: false,
          creditCard: { creditCardNumber: '4242', creditCardBrand: 'VISA' },
          invoiceUrl: 'https://sandbox.asaas.com/i/pay1',
        },
      },
    });
    const g = createAsaasGateway(KEY, search);
    expect(await g.findSubscription('sub_1')).toEqual({
      id: 'sub_1',
      customerId: 'cus_1',
      checkoutId: 'chk_1',
      cycle: 'mensal',
      amountCents: 7990,
      method: 'cartao',
      createdOn: '2026-12-18',
      nextChargeDate: '2027-01-01',
      active: true,
    });
    expect(await g.findCharge('pay_1')).toMatchObject({
      subscriptionId: 'sub_1',
      amountCents: 7990,
      status: 'paga',
      dueDate: '2027-01-01',
      cardLast4: '4242',
      invoiceUrl: 'https://sandbox.asaas.com/i/pay1',
      removed: false,
    });
  });

  it('what does not exist returns null; a strange id does not even go to the network', async () => {
    const { search, calls } = fake({});
    const g = createAsaasGateway(KEY, search);
    expect(await g.findCharge('pay_nao_existe')).toBeNull();
    expect(await g.findSubscription('../customers')).toBeNull();
    expect(calls).toHaveLength(1);
  });

  it('an Asaas error or a response outside the format is GatewayUnavailable', async () => {
    const { search } = fake({
      'GET /payments/pay_1': { status: 500 },
      'GET /payments/pay_2': { body: { id: 'pay_2' } },
    });
    const g = createAsaasGateway(KEY, search);
    await expect(g.findCharge('pay_1')).rejects.toBeInstanceOf(GatewayUnavailable);
    await expect(g.findCharge('pay_2')).rejects.toBeInstanceOf(GatewayUnavailable);
    const withoutNetwork: Fetch = async () => {
      throw new TypeError('fetch failed');
    };
    await expect(createAsaasGateway(KEY, withoutNetwork).findCharge('pay_1')).rejects.toBeInstanceOf(
      GatewayUnavailable,
    );
  });

  it('an invoice link outside the Asaas domain does not pass', async () => {
    const { search } = fake({
      'GET /payments/pay_2': {
        body: {
          id: 'pay_2',
          status: 'PENDING',
          subscription: 'sub_1',
          value: 79.9,
          billingType: 'PIX',
          dueDate: '2027-01-01',
          invoiceUrl: 'https://exemplo.invalid/fatura',
        },
      },
    });
    expect((await createAsaasGateway(KEY, search).findCharge('pay_2'))?.invoiceUrl).toBeNull();
  });

  it('cancelling removes the subscription; if it no longer exists, that is fine', async () => {
    const { search, calls } = fake({ 'DELETE /subscriptions/sub_1': { body: { deleted: true } } });
    const g = createAsaasGateway(KEY, search);
    await g.cancelSubscription('sub_1');
    await g.cancelSubscription('sub_2');
    expect(calls.map((c) => `${c.init.method} ${c.url}`)).toEqual([
      'DELETE https://api-sandbox.asaas.com/v3/subscriptions/sub_1',
      'DELETE https://api-sandbox.asaas.com/v3/subscriptions/sub_2',
    ]);
  });
});

describe('Asaas Pix subscription (issue 233)', () => {
  const pix = {
    payer: { name: 'Pessoa de Teste', document: '52998224725', email: 'pessoa@exemplo.invalid' },
    cycle: 'mensal' as const,
    amountCents: 9900,
    firstChargeDate: '2026-12-30',
  };
  const responses = (invoiceUrl: string | null) => ({
    'POST /customers': { body: { id: 'cus_1' } },
    'POST /subscriptions': { body: { id: 'sub_1' } },
    'GET /subscriptions/sub_1/payments': { body: { data: [{ invoiceUrl }] } },
  });

  it('creates customer, Pix subscription and reads the first charge page', async () => {
    const { search, calls } = fake(responses('https://sandbox.asaas.com/i/abc'));
    const created = await createAsaasGateway(KEY, search).createPixSubscription(pix);
    expect(created).toEqual({
      customerId: 'cus_1',
      subscriptionId: 'sub_1',
      firstInvoiceUrl: 'https://sandbox.asaas.com/i/abc',
    });
    expect(calls.map((c) => `${c.init.method} ${c.url.replace(SANDBOX_BASE, '')}`)).toEqual([
      'POST /customers',
      'POST /subscriptions',
      'GET /subscriptions/sub_1/payments',
    ]);
    expect(JSON.parse(calls[1]!.init.body as string)).toMatchObject({
      customer: 'cus_1',
      billingType: 'PIX',
      cycle: 'MONTHLY',
      value: 99,
      nextDueDate: '2026-12-30',
    });
    expect(calls.some((c) => c.url.includes('pixQrCode'))).toBe(false);
  });

  it('refuses a first charge page outside the Asaas domain', async () => {
    const { search } = fake(responses('https://asaas.com.exemplo.invalid/i/abc'));
    await expect(createAsaasGateway(KEY, search).createPixSubscription(pix)).rejects.toBeInstanceOf(
      GatewayUnavailable,
    );
  });

  it('fails as unavailable on a non-2xx answer, without the document in the message', async () => {
    const { search } = fake({ 'POST /customers': { status: 400, body: {} } });
    const error = await createAsaasGateway(KEY, search)
      .createPixSubscription(pix)
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(GatewayUnavailable);
    expect(String((error as Error).message)).not.toContain(pix.payer.document);
  });
});
