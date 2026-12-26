import Link from 'next/link';
import { redirect } from 'next/navigation';
import { dateInText, trialSummary } from '@/domain/rules/plan-notices';
import { plans } from '@/i18n/pt-BR/plans';
import { startProTrial } from '../actions';
import { BillingBar, BillingHeader, TestSummary, loadForOwner } from '../billing-screens';

const T = plans.trial;

// Try Pro for 14 days (issue 202): starts right away, no card and no payment.
// The dates are the ones the database will set: the end on day 14, reminders on days 10 and 13.
export default async function TrialPage() {
  const { subscription } = await loadForOwner();
  if (subscription.trialEndsAt !== null || subscription.plan === 'pro') redirect('/plano/continuar');
  const summary = trialSummary(new Date());

  return (
    <main>
      <BillingHeader title={T.title} goBack="/plano" />
      <form className="pilha" action={startProTrial}>
        <p>{T.intro}</p>
        <TestSummary
          title={T.summary}
          lines={[
            [T.today, T.todayAmount],
            [T.trialUntil, dateInText(summary.endsAt)],
            [T.card, T.cardNotNeeded],
            [T.reminders, T.remindersDates(summary.firstReminder, summary.secondReminder)],
          ]}
        />
        <p>{T.remindersNote}</p>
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
