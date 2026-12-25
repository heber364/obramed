import Link from 'next/link';
import { redirect } from 'next/navigation';
import { GatewayUnavailable, type GatewayCharge, type ChargePix } from '@/domain/billing';
import { dateInText, PIX, priceInText } from '@/domain/rules/plan-notices';
import { canOpenCheckout } from '@/domain/rules/billing';
import { billingGateway } from '@/infra/billing';
import { LockIcon } from '@/app/icons';
import { plans } from '@/i18n/pt-BR/plans';
import { goToPayment } from '../actions';
import { ErrorNotice, BillingBar, BillingHeader, loadForOwner, readError } from '../billing-screens';
import { PixCode } from './pix-code';

const T = plans.billing;

const OPEN = new Set<GatewayCharge['status']>(['pendente', 'atrasada']);

// Pay now (issue 79). Three cases:
// - open monthly Pix: the QR code and the copy-and-paste code, here in the app;
// - declined card: the Asaas invoice, to pay with another card or Pix;
// - end of the Pix trial: the Asaas payment page (it asks for the CPF).
export default async function PayPage({ searchParams }: { searchParams: Promise<{ erro?: string }> }) {
  const { subscription: assinatura, billing: cobranca } = await loadForOwner();
  let error = readError((await searchParams).erro);
  const gateway = billingGateway();

  let pix: ChargePix | null = null;
  if (cobranca.pendingChargeId && gateway) {
    let invoice: string | null = null;
    try {
      const pending = await gateway.findCharge(cobranca.pendingChargeId);
      if (pending && !pending.removed && OPEN.has(pending.status)) {
        if (pending.method === 'pix') pix = await gateway.chargePix(pending.id);
        else invoice = pending.invoiceUrl;
      }
    } catch (e) {
      if (!(e instanceof GatewayUnavailable)) throw e;
      error = 'asaas';
    }
    if (invoice) redirect(invoice);
  }

  if (pix) {
    return (
      <main>
        <BillingHeader title={PIX.title} goBack="/plano" />
        <div className="pilha">
          <p>{PIX.text}</p>
          {/* O QR code vem do Asaas como PNG; o CSP já aceita imagem data:. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            className="pix__qr"
            src={`data:image/png;base64,${pix.qrCodePngBase64}`}
            alt={T.pixQrAlt}
            width={240}
            height={240}
          />
          {pix.expiresAt && <p className="texto-suave">{T.validUntil(dateInText(pix.expiresAt))}</p>}
          <PixCode code={pix.copyPaste} />
        </div>
      </main>
    );
  }

  if (!canOpenCheckout(assinatura, cobranca.paymentMethod, new Date())) {
    if (error) {
      return (
        <main>
          <BillingHeader title={T.payTitle} goBack="/plano" />
          <div className="pilha">
            <ErrorNotice error={error} />
            <Link className="botao botao--secundario" href="/plano/pagar">
              {plans.tryAgain}
            </Link>
          </div>
        </main>
      );
    }
    redirect('/plano');
  }

  const cycle = cobranca.cycle ?? 'mensal';
  return (
    <main>
      <BillingHeader title={T.payTitle} goBack="/plano" />
      <form className="pilha" action={goToPayment}>
        <input type="hidden" name="ciclo" value={cycle} />
        <input type="hidden" name="comTeste" value="0" />
        <input type="hidden" name="tela" value="pagar" />
        <ErrorNotice error={error} />
        <p>{T.payNotice(priceInText(cycle))}</p>
        <BillingBar>
          <button className="botao" type="submit">
            <LockIcon />
            {T.continueToPayment}
          </button>
        </BillingBar>
      </form>
    </main>
  );
}
