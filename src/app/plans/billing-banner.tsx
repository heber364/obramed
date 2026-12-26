import Link from 'next/link';
import { requireSession } from '@/auth/require-session';
import { returnNotice, planBand, type PlanBand, type GatewayReturn } from '@/domain/rules/plan-notices';
import { ACTIVE_PROJECTS_ON_FREE, canChangePlan } from '@/domain/rules/plans';
import { projectsBeyondFree, trialNoticeStage, type TrialNoticeStage } from '@/domain/rules/trial-notice';
import { data } from '@/infra/data';
import { AlertIcon, CheckIcon, ClockIcon, CloseIcon } from '@/app/icons';
import { plans as T } from '@/i18n/pt-BR/plans';
import { dateInText } from '@/domain/rules/plan-notices';
import { daysLeft } from '@/domain/rules/trial-notice';
import { PLAN_ROUTE } from './helpers';
import { closeTrialNotice } from './trial-notice-actions';
import { trialNoticeDismissed } from './trial-notice-cookie';

// Billing strip at the top of the project Home and the Asaas return notice
// (issue 79, designs of the strips and notices).

const RETURNS: ReadonlySet<string> = new Set<GatewayReturn>(['feito', 'sem-concluir', 'teste']);

/** The URL `plano` value, if it is a known return. */
export function readReturn(amount: string | undefined): GatewayReturn | null {
  return amount && RETURNS.has(amount) ? (amount as GatewayReturn) : null;
}

async function load() {
  const session = await requireSession();
  const loaded = await data().forCompany(session, async (repos) => ({
    assinatura: await repos.subscription.forCompany(),
    cobranca: await repos.subscription.billing(),
    podeAssinar: canChangePlan(await repos.members.myRole()),
    activeCount: await repos.projects.countActive(),
  }));
  return { ...loaded, companyId: session.companyId };
}

/**
 * The top of the project Home: a trial notice (one at a time, closable) or else the
 * billing band. While a trial notice applies, it replaces the old end-of-trial band.
 */
export async function BillingBanner({ projectId }: { projectId: string }) {
  const { assinatura, cobranca, podeAssinar, activeCount, companyId } = await load();
  const now = new Date();
  const stage = trialNoticeStage(assinatura, cobranca.gatewaySubscriptionId !== null, now);
  // Before the end, only the owner sees it (the same as the payment bands).
  if (stage && (stage === 'ended' || podeAssinar)) {
    if (await trialNoticeDismissed(companyId, stage)) return null;
    return (
      <TrialNotice
        stage={stage}
        trialEnd={assinatura.trialEndsAt}
        now={now}
        owner={podeAssinar}
        projectId={projectId}
        beyondFree={stage === 'ended' ? null : projectsBeyondFree(activeCount, ACTIVE_PROJECTS_ON_FREE)}
      />
    );
  }
  const banner = planBand(assinatura, cobranca, podeAssinar, now);
  if (!banner) return null;
  return <Banner banner={banner} />;
}

function TrialNotice({
  stage,
  trialEnd,
  now,
  owner,
  projectId,
  beyondFree,
}: {
  stage: TrialNoticeStage;
  trialEnd: Date | null;
  now: Date;
  owner: boolean;
  projectId: string;
  beyondFree: { count: number; limit: number } | null;
}) {
  const N = T.trialNotice;
  const end = trialEnd ?? now;
  const copy =
    stage === 'day10'
      ? { title: N.day10.title(daysLeft(end, now)), text: N.day10.text }
      : stage === 'day13'
        ? { title: N.day13.title(dateInText(end)), text: N.day13.text }
        : stage === 'day14'
          ? N.day14
          : N.ended;
  return (
    <section
      className={`placa-do-teste placa-do-teste--${stage}`}
      aria-label={N.label}
      data-trial-notice={stage}
    >
      <div className="placa-do-teste__faixa" aria-hidden="true" />
      <div className="placa-do-teste__corpo">
        <div className="placa-do-teste__topo">
          <p className="placa-do-teste__rotulo">{N.label}</p>
          <form action={closeTrialNotice}>
            <input type="hidden" name="stage" value={stage} />
            <input type="hidden" name="obraId" value={projectId} />
            <button type="submit" className="botao-icone" aria-label={N.close}>
              <CloseIcon />
            </button>
          </form>
        </div>
        <h2 className="placa-do-teste__titulo">{copy.title}</h2>
        <p>{copy.text}</p>
        {beyondFree && (
          <p className="placa-do-teste__extra">{N.beyondFree(beyondFree.count, beyondFree.limit)}</p>
        )}
        {owner && (
          <Link className="botao placa-do-teste__botao" href={`${PLAN_ROUTE}/continuar`}>
            {stage === 'ended' ? N.subscribe : N.continueOnPro}
          </Link>
        )}
      </div>
    </section>
  );
}

export function Banner({ banner: banner }: { banner: PlanBand }) {
  const error = banner.type === 'atrasado';
  return (
    <div
      className={`faixa-do-plano${error ? ' faixa-do-plano--erro' : ''}`}
      role={error ? 'alert' : 'status'}
    >
      {error ? <AlertIcon /> : <ClockIcon />}
      <div className="faixa-do-plano__texto">
        <p>{banner.text}</p>
        {banner.action === 'ver' && <Link href={PLAN_ROUTE}>{T.viewMyPlan}</Link>}
      </div>
      {banner.action === 'pagar' && (
        <Link className="botao faixa-do-plano__botao" href={`${PLAN_ROUTE}/pagar`}>
          {T.payNow}
        </Link>
      )}
    </div>
  );
}

export async function AsaasReturnNotice({ back: back }: { back: GatewayReturn }) {
  const { assinatura, cobranca } = await load();
  const notice = returnNotice(back, assinatura, cobranca, new Date());
  const ok = notice.tone === 'sucesso';
  return (
    <div className={`aviso aviso--${notice.tone}`} role="status">
      {ok ? <CheckIcon /> : <AlertIcon />}
      <div className="aviso__corpo">
        <p>{notice.text}</p>
        {notice.tryAgain && (
          <Link className="link-forte" href={`${PLAN_ROUTE}/testar`}>
            {T.tryAgain}
          </Link>
        )}
      </div>
    </div>
  );
}
