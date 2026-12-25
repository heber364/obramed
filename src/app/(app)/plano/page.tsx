import Link from 'next/link';
import { requireSession } from '@/auth/require-session';
import { data } from '@/infra/data';
import { myPlan } from '@/domain/rules/my-plan';
import { cancelConfirmation } from '@/domain/rules/plan-notices';
import { CheckIcon, BackIcon } from '@/app/icons';
import { plans } from '@/i18n/pt-BR/plans';
import { MyPlanBody } from './my-plan';

const T = plans.myPlan;

// My plan (issue 76): which plan the account is on, the usage and the status button.
// The buttons lead to the billing flow (issue 79); only the owner sees the button.
export default async function MyPlanPage({
  searchParams,
}: {
  searchParams: Promise<{ cancelado?: string }>;
}) {
  const session = await requireSession();
  const { plano, assinatura } = await data().forCompany(session, async (repos) => {
    const subscription = await repos.subscription.forCompany();
    const plan = myPlan(
      subscription,
      { activeProjects: await repos.projects.countActive(), usedSpace: await repos.photos.usedSpace() },
      await repos.members.myRole(),
      new Date(),
      await repos.subscription.billing(),
    );
    return { plano: plan, assinatura: subscription };
  });
  const { cancelado } = await searchParams;
  const validUntil = assinatura.paidUntil ?? assinatura.trialEndsAt;
  const showCancelled = cancelado === '1' && assinatura.status === 'cancelada' && validUntil !== null;

  return (
    <main>
      <header className="cabecalho-tela cabecalho-tela--com-acao">
        <Link className="botao-icone" href="/obras" aria-label={T.backToProject}>
          <BackIcon />
        </Link>
        <div className="cabecalho-tela__texto">
          <h1>{T.title}</h1>
        </div>
      </header>
      {showCancelled && (
        <div className="aviso aviso--sucesso" role="status">
          <CheckIcon />
          <p>{cancelConfirmation(validUntil)}</p>
        </div>
      )}
      <MyPlanBody plan={plano} />
    </main>
  );
}
