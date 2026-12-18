import { createHash, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { GatewayIndisponivel } from '@/dominio/cobranca';
import { processarAviso } from '@/dominio/regras/cobranca';
import { gatewayDeCobranca } from '@/infra/cobranca';
import { dados } from '@/infra/dados';
import { env } from '@/lib/env';

// Webhook do Asaas (#79). Fora de qualquer sessão: quem prova que é o Asaas é
// o token no cabeçalho asaas-access-token, o mesmo cadastrado no painel do
// Asaas e em ASAAS_WEBHOOK_TOKEN. Token errado: 401 sem tocar no banco.
//
// O corpo só serve para saber qual objeto mudou. O que muda sai da API do
// Asaas (processarAviso), e cada evento entra uma vez só (o Asaas pode mandar
// o mesmo aviso mais de uma vez). Responde 200 rápido; erro do Asaas ou do
// banco responde 503 e o Asaas manda de novo.

export const dynamic = 'force-dynamic';

const TOKEN_MINIMO = 32;
const CORPO_MAXIMO = 100_000;

const id = z.string().min(1).max(200);
const aviso = z.object({
  id,
  event: z.string().min(1).max(100),
  payment: z.object({ id }).nullish(),
  subscription: z.object({ id }).nullish(),
});

function resposta(status: number, corpo: Record<string, string>): Response {
  return Response.json(corpo, { status, headers: { 'Cache-Control': 'no-store' } });
}

function tokenConfere(recebido: string, esperado: string): boolean {
  // Resumo dos dois antes de comparar: mesmo tamanho, e o tempo da comparação
  // não diz quanto do token está certo.
  const a = createHash('sha256').update(recebido).digest();
  const b = createHash('sha256').update(esperado).digest();
  return timingSafeEqual(a, b);
}

export async function POST(pedido: Request): Promise<Response> {
  const esperado = env.ASAAS_WEBHOOK_TOKEN;
  const gateway = gatewayDeCobranca();
  if (!esperado || esperado.length < TOKEN_MINIMO || !gateway) {
    return resposta(503, { erro: 'cobrança não ligada' });
  }
  if (!tokenConfere(pedido.headers.get('asaas-access-token') ?? '', esperado)) {
    return resposta(401, { erro: 'não autorizado' });
  }

  const texto = await pedido.text();
  if (texto.length > CORPO_MAXIMO) return resposta(413, { erro: 'corpo grande demais' });
  let json: unknown;
  try {
    json = JSON.parse(texto);
  } catch {
    return resposta(400, { erro: 'corpo inválido' });
  }
  const lido = aviso.safeParse(json);
  if (!lido.success) return resposta(400, { erro: 'corpo inválido' });

  try {
    const resultado = await processarAviso(
      {
        id: lido.data.id,
        tipo: lido.data.event,
        cobrancaId: lido.data.payment?.id ?? null,
        assinaturaId: lido.data.subscription?.id ?? null,
      },
      gateway,
      dados().cobranca,
    );
    return resposta(200, { resultado });
  } catch (erro) {
    // Sem o corpo nem a resposta do Asaas no log: trazem dados do cliente.
    console.error(
      'webhook do asaas falhou',
      erro instanceof GatewayIndisponivel ? erro.message : 'erro interno',
    );
    return resposta(503, { erro: 'tente de novo' });
  }
}
