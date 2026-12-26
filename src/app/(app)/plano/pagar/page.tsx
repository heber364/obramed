import Link from 'next/link';
import { redirect } from 'next/navigation';
import { GatewayUnavailable, type GatewayCharge } from '@/domain/billing';
import { payNowTarget } from '@/domain/rules/billing';
import { billingGateway } from '@/infra/billing';
import { plans } from '@/i18n/pt-BR/plans';
import { ErrorNotice, BillingHeader, loadForOwner, readError } from '../billing-screens';

const T = plans.billing;

// "Pagar agora" (issue 205). The app shows no QR code or copy-and-paste code: every payment,
// card or Pix, happens on the Asaas page. With an open charge we go to its invoice page;
// without one (or without a link), to the "Continuar no Pro" screen.
export default async function PayPage({ searchParams }: { searchParams: Promise<{ erro?: string }> }) {
  const { billing: cobranca } = await loadForOwner();
  const error = readError((await searchParams).erro);
  const gateway = billingGateway();

  let charge: GatewayCharge | null = null;
  let unavailable = false;
  if (cobranca.pendingChargeId && gateway) {
    try {
      charge = await gateway.findCharge(cobranca.pendingChargeId);
    } catch (e) {
      if (!(e instanceof GatewayUnavailable)) throw e;
      unavailable = true;
    }
  }

  if (unavailable || error) {
    return (
      <main>
        <BillingHeader title={T.payTitle} goBack="/plano" />
        <div className="pilha">
          <ErrorNotice error={unavailable ? 'asaas' : error} />
          <Link className="botao botao--secundario" href="/plano/pagar">
            {plans.tryAgain}
          </Link>
        </div>
      </main>
    );
  }
  redirect(payNowTarget(charge));
}
