import Link from 'next/link';
import { requireSession } from '@/auth/require-session';
import { dados } from '@/infra/data';
import { myPlan } from '@/domain/rules/my-plan';
import { cancelConfirmation } from '@/domain/rules/plan-notices';
import { IconeOk, IconeVoltar } from '@/app/icons';
import { plans } from '@/i18n/pt-BR/plans';
import { CorpoDoMeuPlano } from './my-plan';

const T = plans.myPlan;

// Meu plano (#76): em que plano a conta está, o uso e o botão da situação.
// Os botões levam ao fluxo da cobrança (#79); só o dono vê o botão.
export default async function PaginaMeuPlano({
  searchParams,
}: {
  searchParams: Promise<{ cancelado?: string }>;
}) {
  const sessao = await requireSession();
  const { plano, assinatura } = await dados().forCompany(sessao, async (repos) => {
    const assinatura = await repos.subscription.forCompany();
    const plano = myPlan(
      assinatura,
      { activeProjects: await repos.projects.countActive(), usedSpace: await repos.photos.usedSpace() },
      await repos.members.myRole(),
      new Date(),
      await repos.subscription.billing(),
    );
    return { plano, assinatura };
  });
  const { cancelado } = await searchParams;
  const valeAte = assinatura.paidUntil ?? assinatura.trialEndsAt;
  const mostrarCancelado = cancelado === '1' && assinatura.status === 'cancelada' && valeAte !== null;

  return (
    <main>
      <header className="cabecalho-tela cabecalho-tela--com-acao">
        <Link className="botao-icone" href="/obras" aria-label={T.backToProject}>
          <IconeVoltar />
        </Link>
        <div className="cabecalho-tela__texto">
          <h1>{T.title}</h1>
        </div>
      </header>
      {mostrarCancelado && (
        <div className="aviso aviso--sucesso" role="status">
          <IconeOk />
          <p>{cancelConfirmation(valeAte)}</p>
        </div>
      )}
      <CorpoDoMeuPlano plano={plano} />
    </main>
  );
}
