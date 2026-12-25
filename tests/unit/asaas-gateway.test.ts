import { describe, expect, it } from 'vitest';
import { GatewayUnavailable } from '@/domain/billing';
import { SANDBOX_BASE, createAsaasGateway, type Fetch } from '@/infra/asaas/asaas-gateway';

// Chave de mentira: o adaptador só a repassa no cabeçalho.
const CHAVE = 'chave-de-teste';

function falso(respostas: Record<string, { status?: number; corpo?: unknown }>) {
  const chamadas: { url: string; init: RequestInit }[] = [];
  const buscar: Fetch = async (url, init) => {
    chamadas.push({ url, init });
    const chave = `${init.method} ${url.replace(SANDBOX_BASE, '')}`;
    const r = respostas[chave];
    if (!r) return new Response('{}', { status: 404 });
    return new Response(JSON.stringify(r.corpo ?? {}), { status: r.status ?? 200 });
  };
  return { buscar, chamadas };
}

const pedido = {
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

describe('gateway do Asaas sandbox (#79)', () => {
  it('cria o checkout recorrente no sandbox, com a chave só no cabeçalho', async () => {
    const { buscar, chamadas } = falso({
      'POST /checkouts': {
        corpo: { id: 'chk_1', link: 'https://sandbox.asaas.com/checkoutSession/show?id=chk_1' },
      },
    });
    const criado = await createAsaasGateway(CHAVE, buscar).createCheckout(pedido);
    expect(criado).toEqual({ id: 'chk_1', link: 'https://sandbox.asaas.com/checkoutSession/show?id=chk_1' });
    const { url, init } = chamadas[0]!;
    expect(url).toBe('https://api-sandbox.asaas.com/v3/checkouts');
    expect((init.headers as Record<string, string>).access_token).toBe(CHAVE);
    const corpo = JSON.parse(init.body as string);
    expect(corpo).toMatchObject({
      billingTypes: ['CREDIT_CARD', 'PIX'],
      chargeTypes: ['RECURRENT'],
      callback: { successUrl: pedido.returnUrls.success, cancelUrl: pedido.returnUrls.cancelled },
      subscription: { cycle: 'YEARLY', nextDueDate: '2026-12-18' },
      items: [{ name: 'OBRAMED Pro', quantity: 1, value: 799 }],
    });
    expect(corpo.items[0].imageBase64.length).toBeGreaterThan(100);
    expect(init.body).not.toContain(CHAVE);
  });

  it('recusa link de pagamento fora do domínio do Asaas', async () => {
    const { buscar } = falso({
      'POST /checkouts': { corpo: { id: 'chk_1', link: 'https://asaas.com.exemplo.invalid/pagar' } },
    });
    await expect(createAsaasGateway(CHAVE, buscar).createCheckout(pedido)).rejects.toBeInstanceOf(
      GatewayUnavailable,
    );
  });

  it('lê a assinatura e a cobrança no formato da porta', async () => {
    const { buscar } = falso({
      'GET /subscriptions/sub_1': {
        corpo: {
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
        corpo: {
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
    const g = createAsaasGateway(CHAVE, buscar);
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

  it('o que não existe volta null; id estranho nem vai à rede', async () => {
    const { buscar, chamadas } = falso({});
    const g = createAsaasGateway(CHAVE, buscar);
    expect(await g.findCharge('pay_nao_existe')).toBeNull();
    expect(await g.findSubscription('../customers')).toBeNull();
    expect(chamadas).toHaveLength(1);
  });

  it('erro do Asaas ou resposta fora do formato é GatewayIndisponivel', async () => {
    const { buscar } = falso({
      'GET /payments/pay_1': { status: 500 },
      'GET /payments/pay_2': { corpo: { id: 'pay_2' } },
    });
    const g = createAsaasGateway(CHAVE, buscar);
    await expect(g.findCharge('pay_1')).rejects.toBeInstanceOf(GatewayUnavailable);
    await expect(g.findCharge('pay_2')).rejects.toBeInstanceOf(GatewayUnavailable);
    const semRede: Fetch = async () => {
      throw new TypeError('fetch failed');
    };
    await expect(createAsaasGateway(CHAVE, semRede).findCharge('pay_1')).rejects.toBeInstanceOf(
      GatewayUnavailable,
    );
  });

  it('Pix de cobrança em aberto; cobrança paga não tem Pix', async () => {
    const base = { subscription: 'sub_1', value: 79.9, billingType: 'PIX', dueDate: '2027-01-01' };
    const { buscar } = falso({
      'GET /payments/pay_1': { corpo: { id: 'pay_1', status: 'PENDING', ...base } },
      'GET /payments/pay_1/pixQrCode': {
        corpo: { encodedImage: 'iVBOR', payload: '00020126', expirationDate: '2027-01-01 23:59:59' },
      },
      'GET /payments/pay_2': {
        corpo: { id: 'pay_2', status: 'RECEIVED', invoiceUrl: 'https://exemplo.invalid/fatura', ...base },
      },
    });
    const g = createAsaasGateway(CHAVE, buscar);
    expect(await g.chargePix('pay_1')).toEqual({
      copyPaste: '00020126',
      qrCodePngBase64: 'iVBOR',
      expiresAt: new Date('2027-01-02T02:59:59Z'),
    });
    expect(await g.chargePix('pay_2')).toBeNull();
    // Link de fatura fora do domínio do Asaas não passa.
    expect((await g.findCharge('pay_2'))?.invoiceUrl).toBeNull();
  });

  it('cancelar remove a assinatura; se ela já não existe, tudo bem', async () => {
    const { buscar, chamadas } = falso({ 'DELETE /subscriptions/sub_1': { corpo: { deleted: true } } });
    const g = createAsaasGateway(CHAVE, buscar);
    await g.cancelSubscription('sub_1');
    await g.cancelSubscription('sub_2');
    expect(chamadas.map((c) => `${c.init.method} ${c.url}`)).toEqual([
      'DELETE https://api-sandbox.asaas.com/v3/subscriptions/sub_1',
      'DELETE https://api-sandbox.asaas.com/v3/subscriptions/sub_2',
    ]);
  });
});
