import 'server-only';
import type { GatewayDeCobranca } from '@/dominio/cobranca';
import { env } from '@/lib/env';
import { criarGatewayAsaas } from './asaas/gateway-asaas';

/**
 * Ponto único onde o app escolhe o gateway de cobrança (#79). Hoje o Asaas
 * sandbox, quando ASAAS_API_KEY existe. Sem a chave, devolve undefined e as
 * telas dizem que a assinatura ainda não está ligada. Uma chave de produção do
 * Asaas (prefixo $aact_prod_) também desliga: por enquanto, só sandbox.
 */
let instancia: GatewayDeCobranca | undefined;

export function gatewayDeCobranca(): GatewayDeCobranca | undefined {
  const chave = env.ASAAS_API_KEY;
  if (!chave || chave.startsWith('$aact_prod_')) return undefined;
  instancia ??= criarGatewayAsaas(chave);
  return instancia;
}
