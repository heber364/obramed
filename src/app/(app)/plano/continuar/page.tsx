import { redirect } from 'next/navigation';
import { formatDate } from '@/lib/dates';
import { canOpenCheckout, firstChargeDate, isTrialRunning } from '@/domain/rules/billing';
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

// "Continuar no Pro" (issue 203): how to pay and for how long, then the Asaas page. It is the
// target of "Continuar no Pro" in the notices and of "Assinar o Pro". Only the owner gets here.
// During the trial the card is saved now and the first charge is only on day 15.
export default async function ContinueOnProPage({
  searchParams,
}: {
  searchParams: Promise<{ erro?: string }>;
}) {
  const { subscription, billing } = await loadForOwner();
  const now = new Date();
  if (!canOpenCheckout(subscription, billing, now)) redirect('/plano');
  const error = readError((await searchParams).erro);
  const onTrial = isTrialRunning(subscription, now);
  const firstCharge = formatDate(firstChargeDate(subscription, now));

  return (
    <main>
      <BillingHeader title={T.continueTitle} goBack="/plano" />
      <form className="pilha" action={goToPayment} noValidate>
        <input type="hidden" name="tela" value="continuar" />
        <ErrorNotice error={error} />
        <fieldset className="pilha grupo-escolhas">
          <legend>{T.payHow}</legend>
          <label className="escolha-radio escolha-radio--alta">
            <input type="radio" name="forma" value="cartao" defaultChecked={error !== 'payer'} />
            <span className="escolha-do-ciclo__texto">
              <span className="escolha-do-ciclo__rotulo">{T.payCard}</span>
              <span className="escolha__detalhe">{T.payCardText}</span>
            </span>
          </label>
          <label className="escolha-radio escolha-radio--alta">
            <input type="radio" name="forma" value="pix" defaultChecked={error === 'payer'} />
            <span className="escolha-do-ciclo__texto">
              <span className="escolha-do-ciclo__rotulo">{T.payPix}</span>
              <span className="escolha__detalhe">{T.payPixText}</span>
            </span>
          </label>
        </fieldset>
        <fieldset className="pilha pix-payer-fields">
          <legend>{T.pixData.title}</legend>
          <p className="texto-suave">{T.pixData.note}</p>
          <div className="campo">
            <label className="campo__rotulo" htmlFor="pix-name">
              {T.pixData.name}
            </label>
            <input
              id="pix-name"
              className="campo__entrada"
              name="name"
              type="text"
              autoComplete="name"
              minLength={2}
              maxLength={100}
            />
          </div>
          <div className="campo">
            <label className="campo__rotulo" htmlFor="pix-document">
              {T.pixData.document}
            </label>
            <input
              id="pix-document"
              className="campo__entrada"
              name="document"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              maxLength={18}
            />
          </div>
          <div className="campo">
            <label className="campo__rotulo" htmlFor="pix-email">
              {T.pixData.email}
            </label>
            <input
              id="pix-email"
              className="campo__entrada"
              name="email"
              type="email"
              autoComplete="email"
              maxLength={254}
            />
          </div>
        </fieldset>
        <h2 className="texto-suave">{T.howLong}</h2>
        <CycleChoice marked={billing.cycle ?? 'anual'} />
        <p className="texto-suave">{onTrial ? T.continueNoticeTrial(firstCharge) : T.continueNotice}</p>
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
