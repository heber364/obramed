import Link from 'next/link';
import { cookies } from 'next/headers';
import { requireSession } from '@/auth/require-session';
import { canChangePlan } from '@/domain/rules/plans';
import {
  daysUntil,
  isDismissed,
  overLimitNotice,
  trialNoticeStage,
  type TrialNoticeStage,
} from '@/domain/rules/trial-notice';
import { data } from '@/infra/data';
import { formatDate, todayInSaoPaulo } from '@/lib/dates';
import { trialNotice as T } from '@/i18n/pt-BR/trial-notice';
import { dismissTrialNotice, TRIAL_NOTICE_COOKIE } from './trial-notice-actions';
import { PLAN_ROUTE } from './helpers';

// Trial notice at the top of Início (issue 204): "Placa de obra" look, one at a time, closable.

async function load() {
  const session = await requireSession();
  const loaded = await data().forCompany(session, async (repos) => ({
    subscription: await repos.subscription.forCompany(),
    billing: await repos.subscription.billing(),
    isOwner: canChangePlan(await repos.members.myRole()),
    activeProjects: await repos.projects.countActive(),
  }));
  return { ...loaded, companyId: session.companyId };
}

export async function TrialNotice() {
  const { subscription, billing, isOwner, activeProjects, companyId } = await load();
  const now = new Date();
  const stage = trialNoticeStage(subscription, billing, now);
  if (!stage) return null;
  // The trial days: only the owner. "Ended": everyone, but the button is only for the owner.
  if (stage !== 'ended' && !isOwner) return null;
  if (isDismissed((await cookies()).get(TRIAL_NOTICE_COOKIE)?.value, companyId, stage)) return null;

  const end = subscription.trialEndsAt as Date;
  const { title, text } = copy(stage, end, now);
  const over = stage === 'ended' ? null : overLimitNotice(activeProjects);
  const last = stage === 'day14';

  return (
    <section className={`aviso-do-teste${last ? ' aviso-do-teste--ultimo' : ''}`} aria-label={T.label}>
      <span className="aviso-do-teste__faixa" aria-hidden="true" />
      <div className="aviso-do-teste__corpo">
        <div className="aviso-do-teste__topo">
          <p className="aviso-do-teste__rotulo">{T.label}</p>
          <form action={dismissTrialNotice}>
            <input type="hidden" name="stage" value={stage} />
            <button className="aviso-do-teste__fechar" type="submit" aria-label={T.close}>
              ×
            </button>
          </form>
        </div>
        <h2 className="aviso-do-teste__titulo">{title}</h2>
        <p>{text}</p>
        {over && <p className="aviso-do-teste__extra">{T.overLimit(over.projects, over.limit)}</p>}
        {isOwner && (
          <Link className="botao aviso-do-teste__botao" href={`${PLAN_ROUTE}/continuar`}>
            {stage === 'ended' ? T.subscribe : T.continueOnPro}
          </Link>
        )}
      </div>
    </section>
  );
}

function copy(stage: TrialNoticeStage, end: Date, now: Date): { title: string; text: string } {
  switch (stage) {
    case 'day10':
      return { title: T.day10.title(daysUntil(end, now)), text: T.day10.text };
    case 'day13': {
      const tomorrow = formatDate(todayInSaoPaulo(end)).slice(0, 5);
      return { title: T.day13.title(tomorrow), text: T.day13.text };
    }
    case 'day14':
      return T.day14;
    case 'ended':
      return T.ended;
  }
}
