import { redirect } from 'next/navigation';
import { CHOICE } from '@/domain/rules/plan-notices';
import { canOpenCheckout } from '@/domain/rules/billing';
import { LockIcon } from '@/app/icons';
import { plans } from '@/i18n/pt-BR/plans';
import { goToPayment } from '../actions';
import {
  ErrorNotice,
  BillingBar,
  BillingHeader,
  loadForOwner,
  CycleChoice,
  readError,
} from '../billing-screens';

const T = plans.billing;

// Subscribe to Pro without a trial, or subscribe again (issue 79): yearly or monthly and the
// Asaas payment page (card or Pix, charged today).
export default async function SubscribePage({ searchParams }: { searchParams: Promise<{ erro?: string }> }) {
  const { subscription: assinatura, billing: cobranca } = await loadForOwner();
  if (!canOpenCheckout(assinatura, cobranca.paymentMethod, new Date())) redirect('/plano');
  const error = readError((await searchParams).erro);

  return (
    <main>
      <BillingHeader title={CHOICE.title} goBack="/plano" />
      <form className="pilha" action={goToPayment}>
        <input type="hidden" name="comTeste" value="0" />
        <ErrorNotice error={error} />
        <CycleChoice marked={cobranca.cycle ?? 'anual'} />
        <p className="texto-suave">{T.subscribeNotice}</p>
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
