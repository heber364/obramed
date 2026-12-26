import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { Subscription } from '@/domain/entities';
import { cancelScreen } from '@/domain/rules/plan-notices';
import { plans } from '@/i18n/pt-BR/plans';
import { cancelProAction } from '../actions';
import { ErrorNotice, BillingBar, BillingHeader, loadForOwner, readError } from '../billing-screens';

const T = plans.billing;

const CANCELLING_STATUSES = new Set<Subscription['status']>(['teste', 'ativa', 'atrasada']);

// Cancel the Pro trial or subscription (issue 79, design Pl-cancelar). The design
// shows a sheet over My plan; here it is a screen, to work without JavaScript and
// with the phone's back button.
export default async function CancelPage({ searchParams }: { searchParams: Promise<{ erro?: string }> }) {
  const { subscription: assinatura } = await loadForOwner();
  if (assinatura.plan !== 'pro' || !CANCELLING_STATUSES.has(assinatura.status)) redirect('/plano');
  const error = readError((await searchParams).erro);
  const { onTrial: inTrial, title: title, text: text } = cancelScreen(assinatura, new Date());

  return (
    <main>
      <BillingHeader title={title} goBack="/plano" />
      <form className="pilha" action={cancelProAction}>
        <ErrorNotice error={error} />
        <p>{text}</p>
        <BillingBar>
          <button className="botao botao--perigo" type="submit">
            {inTrial ? T.cancelTrial : T.cancelSubscription}
          </button>
          <Link className="botao botao--secundario" href="/plano">
            {T.keepPro}
          </Link>
        </BillingBar>
      </form>
    </main>
  );
}
