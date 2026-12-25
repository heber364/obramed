import Link from 'next/link';
import { redirect } from 'next/navigation';
import {
  dateInText,
  trialEndStartingNow,
  payBy,
  priceInText,
  pixTrialText,
} from '@/domain/rules/plan-notices';
import { plans } from '@/i18n/pt-BR/plans';
import { startPixTrial } from '../../actions';
import { BillingBar, BillingHeader, loadForOwner, readCycle, TestSummary } from '../../billing-screens';

const T = plans.trial;

// Try Pro with Pix (issue 79, design Pl-teste-pix): starts right away, no card. At the
// end of the trial the Pix to continue appears.
export default async function PixTestPage({ searchParams }: { searchParams: Promise<{ ciclo?: string }> }) {
  const { subscription: assinatura } = await loadForOwner();
  if (assinatura.trialEndsAt !== null || assinatura.plan === 'pro') redirect('/plano/assinar');
  const cycle = readCycle((await searchParams).ciclo);
  const endValue = trialEndStartingNow(new Date());

  return (
    <main>
      <BillingHeader title={T.pixTitle} goBack={`/plano/testar/cartao?ciclo=${cycle}`} />
      <form className="pilha" action={startPixTrial}>
        <input type="hidden" name="ciclo" value={cycle} />
        <p>{pixTrialText(cycle, endValue)}</p>
        <TestSummary
          cycle={cycle}
          lines={[
            [T.today, T.todayAmount],
            [T.trialUntil, dateInText(endValue)],
            [T.firstPix, T.priceOn(priceInText(cycle), dateInText(endValue))],
            [T.payUntil, dateInText(payBy(endValue))],
          ]}
        />
        <Link className="link-forte" href={`/plano/testar/cartao?ciclo=${cycle}`}>
          {T.preferCard}
        </Link>
        <BillingBar>
          <button className="botao" type="submit">
            {T.start}
          </button>
          <Link className="botao botao--secundario" href="/plano">
            {plans.notNow}
          </Link>
        </BillingBar>
      </form>
    </main>
  );
}
