'use server';

import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { requireSession } from '@/auth/require-session';
import { GatewayUnavailable } from '@/domain/billing';
import { openCheckout, openPixSubscription, cancelPro } from '@/domain/rules/billing';
import { readPixPayer } from '@/domain/rules/payer';
import { SubscriptionInOtherStatus, OnlyOwnerChangesPlan, TrialAlreadyUsed } from '@/domain/rules/plans';
import { billingGateway } from '@/infra/billing';
import { data } from '@/infra/data';

// Pro billing actions (issue 79). The company always comes from the session; from
// the form only the cycle and whether it is a trial come. Whoever is not the owner is
// refused in the domain and again in the database.

const checkoutRequest = z.object({
  ciclo: z.enum(['mensal', 'anual']),
  // Which screen it came from, to go back to it with the error notice.
  tela: z.enum(['continuar', 'pagar']).catch('continuar'),
  // Only card for now: Asaas refuses Pix in a recurring checkout (issue 200). Pix comes in its own PR.
  forma: z.enum(['cartao', 'pix']).catch('cartao'),
});

/** The app address, for Asaas to send the person back. */
async function appOrigin(): Promise<string> {
  const h = await headers();
  const host = h.get('x-forwarded-host') ?? h.get('host') ?? 'localhost:3000';
  const local = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host);
  return `${local ? 'http' : 'https'}://${host}`;
}

/** Goes to the Asaas payment page: trial with card, subscribe or pay at the end of the Pix trial. */
export async function goToPayment(form: FormData): Promise<void> {
  const session = await requireSession();
  const readOne = checkoutRequest.safeParse({
    ciclo: form.get('ciclo'),
    tela: form.get('tela'),
    forma: form.get('forma'),
  });
  if (!readOne.success) redirect('/plano');
  const { ciclo, tela, forma } = readOne.data;
  const back = `/plano/${tela}?`;
  const gateway = billingGateway();
  if (!gateway) redirect(`${back}erro=desligado`);

  // Pix: the payer data goes only to the gateway (issue 233). It is never stored or logged.
  const payer =
    forma === 'pix'
      ? readPixPayer({
          name: form.get('nome'),
          document: form.get('documento'),
          email: form.get('email'),
        })
      : null;
  if (forma === 'pix' && !payer) redirect(`${back}erro=pagador`);

  let link: string;
  try {
    link = payer
      ? await openPixSubscription(data(), session, gateway, { cycle: ciclo, payer })
      : await openCheckout(data(), session, gateway, {
          cycle: ciclo,
          withTrial: false,
          origin: await appOrigin(),
        });
  } catch (error) {
    if (error instanceof GatewayUnavailable) redirect(`${back}erro=asaas`);
    if (error instanceof TrialAlreadyUsed) redirect('/plano/continuar');
    if (error instanceof OnlyOwnerChangesPlan || error instanceof SubscriptionInOtherStatus)
      redirect('/plano');
    throw error;
  }
  redirect(link);
}

/** Starts the 14 days of Pro, no card and no payment. The company comes only from the session. */
export async function startProTrial(): Promise<void> {
  const session = await requireSession();
  try {
    await data().forCompany(session, (repos) => repos.subscription.startTrial());
  } catch (error) {
    if (error instanceof TrialAlreadyUsed) redirect('/plano/continuar');
    if (error instanceof OnlyOwnerChangesPlan || error instanceof SubscriptionInOtherStatus)
      redirect('/plano');
    throw error;
  }
  planChanged();
  redirect('/obras?plano=teste');
}

/** Cancela o teste ou a assinatura. */
export async function cancelProAction(): Promise<void> {
  const session = await requireSession();
  const gateway = billingGateway();
  try {
    // With no gateway on, only the Pix trial cancels: it does not go through Asaas.
    await cancelPro(data(), session, gateway ?? withoutGateway);
  } catch (error) {
    if (error instanceof GatewayUnavailable) redirect('/plano/cancelar?erro=asaas');
    if (error instanceof OnlyOwnerChangesPlan || error instanceof SubscriptionInOtherStatus)
      redirect('/plano');
    throw error;
  }
  planChanged();
  redirect('/plano?cancelado=1');
}

/**
 * The plan changed: the project screens kept in the browser go stale. The
 * project bar lives in the layout (issue 128) and is not redone when switching tabs,
 * so without this the Launch button could stay on or off for no reason.
 */
function planChanged(): void {
  revalidatePath('/obras', 'layout');
}

/** Gateway that only fails: the Pix trial cancels without it. */
const withoutGateway = {
  name: 'nenhum',
  createCheckout: failure,
  createPixSubscription: failure,
  findSubscription: failure,
  findCharge: failure,
  cancelSubscription: failure,
};

async function failure(): Promise<never> {
  throw new GatewayUnavailable('cobrança não ligada');
}
