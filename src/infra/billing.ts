import 'server-only';
import type { BillingGateway } from '@/domain/billing';
import { env } from '@/lib/env';
import { createAsaasGateway } from './asaas/asaas-gateway';

/**
 * Single place where the app chooses the billing gateway (#79). Today that is the
 * Asaas sandbox, when ASAAS_API_KEY exists. Without the key it returns undefined
 * and the screens say the subscription is not enabled yet. An Asaas production
 * key (prefix $aact_prod_) also turns it off: sandbox only for now.
 */
let instance: BillingGateway | undefined;

export function billingGateway(): BillingGateway | undefined {
  const key = env.ASAAS_API_KEY;
  if (!key || key.startsWith('$aact_prod_')) return undefined;
  instance ??= createAsaasGateway(key);
  return instance;
}
