import { beforeEach, describe, expect, it, vi } from 'vitest';
import { criarGatewayEmMemoria, type GatewayEmMemoria } from '@/infra/memoria/gateway-em-memoria';

// Token de mentira, só para o teste (32+ caracteres, como o webhook exige).
const TOKEN = 'a'.repeat(40);

const ambiente = vi.hoisted(() => ({ env: { ASAAS_WEBHOOK_TOKEN: undefined as string | undefined } }));
const estado = vi.hoisted(() => ({ gateway: undefined as unknown, aplicarEvento: vi.fn() }));

vi.mock('@/lib/env', () => ambiente);
vi.mock('@/infra/cobranca', () => ({ gatewayDeCobranca: () => estado.gateway }));
vi.mock('@/infra/dados', () => ({
  dados: () => ({ cobranca: { aplicarEvento: estado.aplicarEvento } }),
}));

const { POST } = await import('@/app/api/cobranca/asaas/route');

function pedido(corpo: unknown, token: string | null = TOKEN): Request {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token !== null) headers['asaas-access-token'] = token;
  return new Request('https://obramed.teste/api/cobranca/asaas', {
    method: 'POST',
    headers,
    body: typeof corpo === 'string' ? corpo : JSON.stringify(corpo),
  });
}

let g: GatewayEmMemoria;

beforeEach(() => {
  g = criarGatewayEmMemoria();
  estado.gateway = g;
  estado.aplicarEvento.mockReset().mockResolvedValue('aplicado');
  ambiente.env.ASAAS_WEBHOOK_TOKEN = TOKEN;
});

describe('webhook do Asaas (#79)', () => {
  it('token errado ou ausente: 401 sem tocar no banco nem no gateway', async () => {
    const buscar = vi.spyOn(g, 'buscarCobranca');
    for (const token of [null, '', 'outro-token', `${TOKEN}x`]) {
      const r = await POST(
        pedido({ id: 'evt_1', event: 'PAYMENT_CONFIRMED', payment: { id: 'pay_1' } }, token),
      );
      expect(r.status).toBe(401);
    }
    expect(buscar).not.toHaveBeenCalled();
    expect(estado.aplicarEvento).not.toHaveBeenCalled();
  });

  it('sem token configurado (ou curto) ou sem gateway: 503', async () => {
    ambiente.env.ASAAS_WEBHOOK_TOKEN = undefined;
    expect((await POST(pedido({ id: 'evt_1', event: 'X' }))).status).toBe(503);
    ambiente.env.ASAAS_WEBHOOK_TOKEN = 'curto';
    expect((await POST(pedido({ id: 'evt_1', event: 'X' }, 'curto'))).status).toBe(503);
    ambiente.env.ASAAS_WEBHOOK_TOKEN = TOKEN;
    estado.gateway = undefined;
    expect((await POST(pedido({ id: 'evt_1', event: 'X' }))).status).toBe(503);
  });

  it('corpo inválido: 400', async () => {
    expect((await POST(pedido('não é json'))).status).toBe(400);
    expect((await POST(pedido({ event: 'PAYMENT_CONFIRMED' }))).status).toBe(400);
  });

  it('token certo e cobrança que não existe: 200, ignorado, nada aplicado', async () => {
    const r = await POST(pedido({ id: 'evt_1', event: 'PAYMENT_CONFIRMED', payment: { id: 'pay_falso' } }));
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ resultado: 'ignorado' });
    expect(estado.aplicarEvento).not.toHaveBeenCalled();
  });

  it('aviso real: confere na API e aplica, com o id do evento', async () => {
    g.assinaturas.set('sub_1', {
      id: 'sub_1',
      clienteId: 'cus_1',
      checkoutId: 'chk_1',
      ciclo: 'mensal',
      valorEmCentavos: 7990,
      forma: 'cartao',
      criadaEm: '2026-12-18',
      proximaCobranca: '2026-12-18',
      ativa: true,
    });
    g.cobrancas.set('pay_1', {
      id: 'pay_1',
      assinaturaId: 'sub_1',
      checkoutId: null,
      clienteId: 'cus_1',
      valorEmCentavos: 7990,
      forma: 'cartao',
      situacao: 'paga',
      vencimento: '2026-12-18',
      finalDoCartao: '4242',
      linkDaFatura: null,
      removida: false,
    });
    const r = await POST(
      pedido({
        id: 'evt_1',
        event: 'PAYMENT_CONFIRMED',
        // O corpo pode dizer qualquer coisa: só o id do objeto é usado.
        payment: { id: 'pay_1', value: 999999, status: 'RECEIVED' },
      }),
    );
    expect(r.status).toBe(200);
    expect(estado.aplicarEvento).toHaveBeenCalledTimes(1);
    expect(estado.aplicarEvento.mock.calls[0]?.[0]).toMatchObject({
      gateway: 'asaas',
      eventoId: 'evt_1',
      assinaturaId: 'sub_1',
      checkoutId: 'chk_1',
      mudanca: { plano: 'pro', situacao: 'ativa', finalDoCartao: '4242' },
    });
  });

  it('gateway fora do ar: 503, para o Asaas mandar de novo', async () => {
    g.foraDoAr = true;
    const erro = vi.spyOn(console, 'error').mockImplementation(() => {});
    const r = await POST(pedido({ id: 'evt_1', event: 'PAYMENT_CONFIRMED', payment: { id: 'pay_1' } }));
    expect(r.status).toBe(503);
    expect(JSON.stringify(erro.mock.calls)).not.toContain(TOKEN);
    erro.mockRestore();
  });
});
