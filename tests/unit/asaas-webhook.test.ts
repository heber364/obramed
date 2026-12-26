import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryGateway, type MemoryGateway } from '@/infra/memory/memory-gateway';

// Fake token, only for the test (32+ characters, as the webhook requires).
const TOKEN = 'a'.repeat(40);

const environment = vi.hoisted(() => ({ env: { ASAAS_WEBHOOK_TOKEN: undefined as string | undefined } }));
const state = vi.hoisted(() => ({ gateway: undefined as unknown, aplicarEvento: vi.fn() }));

vi.mock('@/lib/env', () => environment);
vi.mock('@/infra/billing', () => ({ billingGateway: () => state.gateway }));
vi.mock('@/infra/data', () => ({
  data: () => ({ billing: { applyEvent: state.aplicarEvento } }),
}));

const { POST } = await import('@/app/api/cobranca/asaas/route');

function request(body: unknown, token: string | null = TOKEN): Request {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token !== null) headers['asaas-access-token'] = token;
  return new Request('https://obramed.teste/api/cobranca/asaas', {
    method: 'POST',
    headers,
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

let g: MemoryGateway;

beforeEach(() => {
  g = createMemoryGateway();
  state.gateway = g;
  state.aplicarEvento.mockReset().mockResolvedValue('aplicado');
  environment.env.ASAAS_WEBHOOK_TOKEN = TOKEN;
});

describe('Asaas webhook (issue 79)', () => {
  it('wrong or missing token: 401 without touching the database or the gateway', async () => {
    const search = vi.spyOn(g, 'findCharge');
    for (const token of [null, '', 'outro-token', `${TOKEN}x`]) {
      const r = await POST(
        request({ id: 'evt_1', event: 'PAYMENT_CONFIRMED', payment: { id: 'pay_1' } }, token),
      );
      expect(r.status).toBe(401);
    }
    expect(search).not.toHaveBeenCalled();
    expect(state.aplicarEvento).not.toHaveBeenCalled();
  });

  it('no configured token (or short) or no gateway: 503', async () => {
    environment.env.ASAAS_WEBHOOK_TOKEN = undefined;
    expect((await POST(request({ id: 'evt_1', event: 'X' }))).status).toBe(503);
    environment.env.ASAAS_WEBHOOK_TOKEN = 'curto';
    expect((await POST(request({ id: 'evt_1', event: 'X' }, 'curto'))).status).toBe(503);
    environment.env.ASAAS_WEBHOOK_TOKEN = TOKEN;
    state.gateway = undefined;
    expect((await POST(request({ id: 'evt_1', event: 'X' }))).status).toBe(503);
  });

  it('invalid body: 400', async () => {
    expect((await POST(request('não é json'))).status).toBe(400);
    expect((await POST(request({ event: 'PAYMENT_CONFIRMED' }))).status).toBe(400);
  });

  it('right token and a charge that does not exist: 200, ignored, nothing applied', async () => {
    const r = await POST(request({ id: 'evt_1', event: 'PAYMENT_CONFIRMED', payment: { id: 'pay_falso' } }));
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ resultado: 'ignorado' });
    expect(state.aplicarEvento).not.toHaveBeenCalled();
  });

  it('real notice: checks the API and applies, with the event id', async () => {
    g.subscriptions.set('sub_1', {
      id: 'sub_1',
      customerId: 'cus_1',
      checkoutId: 'chk_1',
      cycle: 'mensal',
      amountCents: 7990,
      method: 'cartao',
      createdOn: '2026-12-18',
      nextChargeDate: '2026-12-18',
      active: true,
    });
    g.charges.set('pay_1', {
      id: 'pay_1',
      subscriptionId: 'sub_1',
      checkoutId: null,
      customerId: 'cus_1',
      amountCents: 7990,
      method: 'cartao',
      status: 'paga',
      dueDate: '2026-12-18',
      cardLast4: '4242',
      invoiceUrl: null,
      removed: false,
    });
    const r = await POST(
      request({
        id: 'evt_1',
        event: 'PAYMENT_CONFIRMED',
        // The body can say anything: only the object id is used.
        payment: { id: 'pay_1', value: 999999, status: 'RECEIVED' },
      }),
    );
    expect(r.status).toBe(200);
    expect(state.aplicarEvento).toHaveBeenCalledTimes(1);
    expect(state.aplicarEvento.mock.calls[0]?.[0]).toMatchObject({
      gateway: 'asaas',
      eventId: 'evt_1',
      subscriptionId: 'sub_1',
      checkoutId: 'chk_1',
      change: { plan: 'pro', status: 'ativa', cardLast4: '4242' },
    });
  });

  it('gateway down: 503, so Asaas sends it again', async () => {
    g.down = true;
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const r = await POST(request({ id: 'evt_1', event: 'PAYMENT_CONFIRMED', payment: { id: 'pay_1' } }));
    expect(r.status).toBe(503);
    expect(JSON.stringify(error.mock.calls)).not.toContain(TOKEN);
    error.mockRestore();
  });
});
