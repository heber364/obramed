import { redirect } from 'next/navigation';
import { CHOICE } from '@/domain/rules/plan-notices';
import { BillingBar, BillingHeader, loadForOwner, CycleChoice } from '../billing-screens';

// Try Pro for 14 days (issue 79), step 1: yearly or monthly. The form is a
// GET: the choice only goes to the next screen, nothing changes yet.
export default async function TrialPage() {
  const { subscription: assinatura } = await loadForOwner();
  if (assinatura.trialEndsAt !== null || assinatura.plan === 'pro') redirect('/plano/assinar');

  return (
    <main>
      <BillingHeader title={CHOICE.title} goBack="/plano" />
      <form className="pilha" action="/plano/testar/cartao" method="get">
        <CycleChoice />
        <BillingBar>
          <button className="botao" type="submit">
            {CHOICE.button}
          </button>
        </BillingBar>
      </form>
    </main>
  );
}
