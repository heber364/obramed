import { redirect } from 'next/navigation';
import { requireSession } from '@/auth/require-session';
import { readFirstSteps } from '@/domain/rules/first-steps';
import { data } from '@/infra/data';
import { todayInSaoPaulo } from '@/lib/dates';
import { planoDaTela } from '@/app/plans/load';
import { lerVolta } from '@/app/plans/billing-banner';
import { ListaDePrimeirosPassos } from '../primeiros-passos/list';
import { rotasDosPassos } from '../primeiros-passos/routes';
import { SairDaConta } from '../sign-out-button';
import { ProjectForm } from './project-form';
import { projects as T } from '@/i18n/pt-BR/projects';

// /obras: with an active project, goes straight to it. With no project yet (the
// first login), opens the welcome with the first steps (#77, board
// P-boas-vindas); its "Criar obra" opens the form. With only archived
// projects, opens "Nova obra" directly.
export default async function ProjectsPage({
  searchParams,
}: {
  searchParams: Promise<{ arquivada?: string; nova?: string; plano?: string }>;
}) {
  const session = await requireSession();
  const { arquivada: archived, nova: isNew, plano: back } = await searchParams;
  //   // The page only knows the interface. What guarantees that only projects of the active
  //   // company come is the data adapter (in Postgres, with RLS and a filter).
  const found = await data().forCompany(session, async (repos) => {
    const [active] = await repos.projects.listActive();
    if (active) return { tipo: 'ativa' as const, obraId: active.id };
    const welcome = isNew !== '1' && archived !== '1' && (await repos.projects.list()).length === 0;
    return {
      tipo: 'nova' as const,
      boasVindas: welcome ? await readFirstSteps(repos) : undefined,
      plano: await planoDaTela(repos),
    };
  });
  //   // The return from Asaas (#79) goes on to the project Home, which shows the notice.
  const backFromAsaas = lerVolta(back);
  if (found.tipo === 'ativa') {
    redirect(`/obras/${found.obraId}${backFromAsaas ? `?plano=${backFromAsaas}` : ''}`);
  }

  if (found.boasVindas) {
    return (
      <main>
        <header className="cabecalho-tela cabecalho-tela--com-acao">
          <div className="cabecalho-tela__texto">
            <h1>{T.welcome.title}</h1>
          </div>
          <SairDaConta formato="cabecalho" />
        </header>
        <div className="pilha">
          <ListaDePrimeirosPassos passos={found.boasVindas} rotas={rotasDosPassos(null)} />
        </div>
      </main>
    );
  }

  return (
    <ProjectForm
      mode="criar"
      noticeArchived={archived === '1'}
      plan={{ trialUsed: found.plano.testeUsado, canSubscribe: found.plano.podeAssinar }}
      initialAmounts={{ nome: '', inicio: todayInSaoPaulo(), endereco: '', valorPrevisto: '' }}
    />
  );
}
