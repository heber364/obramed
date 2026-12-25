import { createHash, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { GatewayUnavailable } from '@/domain/billing';
import { processNotice } from '@/domain/rules/billing';
import { billingGateway } from '@/infra/billing';
import { data } from '@/infra/data';
import { env } from '@/lib/env';

// Asaas webhook (issue 79). Outside any session: what proves it is Asaas is the
// token in the asaas-access-token header, the same one registered in the Asaas
// dashboard and in ASAAS_WEBHOOK_TOKEN. Wrong token: 401 without touching the database.
//
// The body only tells which object changed. What changed comes from the Asaas API
// (processNotice), and each event enters only once (Asaas may send the same notice
// more than once). Answers 200 fast; an Asaas or database error answers 503 and
// Asaas sends it again.

export const dynamic = 'force-dynamic';

const TOKEN_MIN = 32;
const MAX_BODY = 100_000;

const id = z.string().min(1).max(200);
const notice = z.object({
  id,
  event: z.string().min(1).max(100),
  payment: z.object({ id }).nullish(),
  subscription: z.object({ id }).nullish(),
});

function response(status: number, body: Record<string, string>): Response {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

function tokenMatches(received: string, expected: string): boolean {
  // Digest of both before comparing: same length, and the comparison time does not
  // say how much of the token is right.
  const a = createHash('sha256').update(received).digest();
  const b = createHash('sha256').update(expected).digest();
  return timingSafeEqual(a, b);
}

export async function POST(request: Request): Promise<Response> {
  const expected = env.ASAAS_WEBHOOK_TOKEN;
  const gateway = billingGateway();
  if (!expected || expected.length < TOKEN_MIN || !gateway) {
    return response(503, { erro: 'cobrança não ligada' });
  }
  if (!tokenMatches(request.headers.get('asaas-access-token') ?? '', expected)) {
    return response(401, { erro: 'não autorizado' });
  }

  const text = await request.text();
  if (text.length > MAX_BODY) return response(413, { erro: 'corpo grande demais' });
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return response(400, { erro: 'corpo inválido' });
  }
  const readOne = notice.safeParse(json);
  if (!readOne.success) return response(400, { erro: 'corpo inválido' });

  try {
    const result = await processNotice(
      {
        id: readOne.data.id,
        type: readOne.data.event,
        chargeId: readOne.data.payment?.id ?? null,
        subscriptionId: readOne.data.subscription?.id ?? null,
      },
      gateway,
      data().billing,
    );
    return response(200, { resultado: result });
  } catch (error) {
    // No body or Asaas response in the log: they carry customer data.
    console.error(
      'webhook do asaas falhou',
      error instanceof GatewayUnavailable ? error.message : 'erro interno',
    );
    return response(503, { erro: 'tente de novo' });
  }
}
