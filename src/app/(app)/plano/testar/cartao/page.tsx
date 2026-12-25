import Link from 'next/link';
import { redirect } from 'next/navigation';
import { dateInText, trialEndStartingNow, priceInText, cardTrialText } from '@/domain/rules/plan-notices';
import { LockIcon } from '@/app/icons';
import { plans } from '@/i18n/pt-BR/plans';
import { goToPayment } from '../../actions';
import {
  ErrorNotice,
  BillingBar,
  BillingHeader,
  loadForOwner,
  readCycle,
  readError,
  TestSummary,
} from '../../billing-screens';

const T = plans.trial;

// Try Pro with a card (issue 79, design Pl-teste-comecar): the card is
// registered on the Asaas page and the first charge is on day 14.
export default async function CardTestPage({
  searchParams,
}: {
  searchParams: Promise<{ ciclo?: string; erro?: string }>;
}) {
  const { subscription: assinatura } = await loadForOwner();
  if (assinatura.trialEndsAt !== null || assinatura.plan === 'pro') redirect('/plano/assinar');
  const search = await searchParams;
  const cycle = readCycle(search.ciclo);
  const error = readError(search.erro);
  const endValue = trialEndStartingNow(new Date());

  return (
    <main>
      <BillingHeader title={T.cardTitle} goBack="/plano/testar" />
      <form className="pilha" action={goToPayment}>
        <input type="hidden" name="ciclo" value={cycle} />
        <input type="hidden" name="comTeste" value="1" />
        <ErrorNotice error={error} />
        <p>{cardTrialText(cycle, endValue)}</p>
        <TestSummary
          cycle={cycle}
          lines={[
            [T.today, T.todayAmount],
            [T.trialUntil, dateInText(endValue)],
            [T.firstCharge, T.priceOn(priceInText(cycle), dateInText(endValue))],
          ]}
        />
        <Link className="link-forte" href={`/plano/testar/pix?ciclo=${cycle}`}>
          {T.preferPix}
        </Link>
        <BillingBar>
          <button className="botao" type="submit">
            <LockIcon />
            {plans.billing.continueToPayment}
          </button>
          <Link className="botao botao--secundario" href="/plano">
            {plans.notNow}
          </Link>
        </BillingBar>
      </form>
    </main>
  );
}
