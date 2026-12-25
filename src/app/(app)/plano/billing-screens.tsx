import Link from 'next/link';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import type { ReactNode } from 'react';
import { requireSession } from '@/auth/require-session';
import type { Subscription, ProBillingCycle, BillingData, Session } from '@/domain/entities';
import { canChangePlan } from '@/domain/rules/plans';
import { CHOICE } from '@/domain/rules/plan-notices';
import { data } from '@/infra/data';
import { ErrorIcon, BackIcon } from '@/app/icons';
import { plans } from '@/i18n/pt-BR/plans';

const T = plans.billing;

// Pieces of the Pro billing screens (issue 79): loading with the owner check, the
// header, the cycle choice and the Asaas error notice.

export interface BillingStatus {
  session: Session;
  subscription: Subscription;
  billing: BillingData;
}

/** Only the owner reaches the pay and cancel screens; the others go back to My plan. */
export async function loadForOwner(): Promise<BillingStatus> {
  const session = await requireSession();
  const { dbRole, subscription, billing } = await data().forCompany(session, async (repos) => ({
    dbRole: await repos.members.myRole(),
    subscription: await repos.subscription.forCompany(),
    billing: await repos.subscription.billing(),
  }));
  if (!canChangePlan(dbRole)) redirect('/plano');
  return { session: session, subscription, billing };
}

const urlCycle = z.enum(['mensal', 'anual']).catch('anual');
const urlError = z.enum(['asaas', 'desligado']).optional().catch(undefined);

export function readCycle(amount: unknown): ProBillingCycle {
  return urlCycle.parse(amount);
}

export type BillingError = z.infer<typeof urlError>;

export function readError(amount: unknown): BillingError {
  return urlError.parse(amount);
}

export const ERROR_TEXT: Record<NonNullable<BillingError>, string> = {
  asaas: T.errors.asaas,
  desligado: T.errors.off,
};

export function ErrorNotice({ error: error }: { error: BillingError }) {
  if (!error) return null;
  return (
    <div className="aviso aviso--erro" role="alert">
      <ErrorIcon />
      <p>{ERROR_TEXT[error]}</p>
    </div>
  );
}

export function BillingHeader({ title: title, goBack: goBack }: { title: string; goBack: string }) {
  return (
    <header className="cabecalho-tela cabecalho-tela--com-acao">
      <Link className="botao-icone" href={goBack} aria-label={T.back}>
        <BackIcon />
      </Link>
      <div className="cabecalho-tela__texto">
        <h1>{title}</h1>
      </div>
    </header>
  );
}

/** Yearly or monthly, with yearly selected (design Pl-escolher-plano). */
export function CycleChoice({ marked: marked = 'anual' }: { marked?: ProBillingCycle }) {
  return (
    <fieldset className="pilha grupo-escolhas escolha-do-ciclo">
      <legend className="visualmente-escondido">{CHOICE.title}</legend>
      {(['anual', 'mensal'] as const).map((cycle) => (
        <label key={cycle} className="escolha-radio escolha-radio--alta">
          <input type="radio" name="ciclo" value={cycle} defaultChecked={cycle === marked} />
          <span className="escolha-do-ciclo__texto">
            <span className="escolha-do-ciclo__rotulo">{CHOICE[cycle].label}</span>
            <span className="escolha__detalhe">{CHOICE[cycle].text}</span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}

/** The dark card with the trial summary. */
export function TestSummary({
  cycle: cycle,
  lines: lines,
}: {
  cycle: ProBillingCycle;
  lines: [string, string][];
}) {
  return (
    <section className="card card--destaque resumo-da-cobranca" aria-label={T.summary}>
      <p className="card__rotulo">{T.summaryTitle(cycle)}</p>
      <dl>
        {lines.map(([label, amount]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{amount}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function BillingBar({ children }: { children: ReactNode }) {
  return <div className="barra-acoes barra-acoes--empilhada">{children}</div>;
}
