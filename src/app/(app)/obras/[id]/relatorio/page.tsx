import Link from 'next/link';
import { IconeVoltar } from '@/app/icons';
import { planoDaTela } from '@/app/plans/load';
import { requireSession } from '@/auth/require-session';
import { data } from '@/infra/data';
import { report as T } from '@/i18n/pt-BR/report';
import { shiftMonth, todayInSaoPaulo, monthOf, monthName, lowercaseMonthName } from '@/lib/dates';
import { findActiveProject } from '../find-project';
import { GenerateReport, type PeriodOption } from './generate-report';

// PDF report (issue #12): choose the period and generate. The PDF comes from the
// ./pdf route, on the server.

export default async function Report({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const project = await findActiveProject(id);
  const session = await requireSession();
  const plan = await data().forCompany(session, (repos) => planoDaTela(repos, project.id));
  const today = todayInSaoPaulo();
  const month = monthOf(today);
  const previous = shiftMonth(month, -1);
  const options: PeriodOption[] = [
    {
      amount: 'mes',
      label: monthName(month),
      detail: T.options.thisMonthDetail,
      inNotice: T.options.ofMonth(lowercaseMonthName(month)),
    },
    {
      amount: 'mes-anterior',
      label: monthName(previous),
      inNotice: T.options.ofMonth(lowercaseMonthName(previous)),
    },
    { amount: 'inicio', label: T.options.sinceStart, inNotice: T.options.wholeProject },
    { amount: 'datas', label: T.options.pickDates, inNotice: T.options.thePeriod },
  ];

  return (
    <main>
      <header className="cabecalho-tela cabecalho-tela--com-acao">
        <Link className="botao-icone" href={`/obras/${project.id}/financeiro`} aria-label={T.backToFinance}>
          <IconeVoltar />
        </Link>
        <div className="cabecalho-tela__texto">
          <h1>{T.title}</h1>
          <p className="cabecalho-tela__sub cabecalho-tela__titulo-curto">{project.name}</p>
        </div>
      </header>
      <GenerateReport
        projectId={project.id}
        options={options}
        today={today}
        plan={{ pro: plan.plano === 'pro', trialUsed: plan.testeUsado, canSubscribe: plan.podeAssinar }}
      />
    </main>
  );
}
