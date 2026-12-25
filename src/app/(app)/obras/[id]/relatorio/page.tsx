import Link from 'next/link';
import { IconeVoltar } from '@/app/icons';
import { planoDaTela } from '@/app/plans/load';
import { requireSession } from '@/auth/require-session';
import { dados } from '@/infra/data';
import { report as T } from '@/i18n/pt-BR/report';
import { shiftMonth, todayInSaoPaulo, monthOf, monthName, lowercaseMonthName } from '@/lib/dates';
import { buscarObraAtiva } from '../find-project';
import { GerarRelatorio, type OpcaoDePeriodo } from './generate-report';

// Relatório em PDF (issue #12): escolher o período e gerar. O PDF sai da rota
// ./pdf, no servidor.

export default async function Relatorio({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const obra = await buscarObraAtiva(id);
  const sessao = await requireSession();
  const plano = await dados().forCompany(sessao, (repos) => planoDaTela(repos, obra.id));
  const hoje = todayInSaoPaulo();
  const mes = monthOf(hoje);
  const anterior = shiftMonth(mes, -1);
  const opcoes: OpcaoDePeriodo[] = [
    {
      valor: 'mes',
      rotulo: monthName(mes),
      detalhe: T.options.thisMonthDetail,
      noAviso: T.options.ofMonth(lowercaseMonthName(mes)),
    },
    {
      valor: 'mes-anterior',
      rotulo: monthName(anterior),
      noAviso: T.options.ofMonth(lowercaseMonthName(anterior)),
    },
    { valor: 'inicio', rotulo: T.options.sinceStart, noAviso: T.options.wholeProject },
    { valor: 'datas', rotulo: T.options.pickDates, noAviso: T.options.thePeriod },
  ];

  return (
    <main>
      <header className="cabecalho-tela cabecalho-tela--com-acao">
        <Link className="botao-icone" href={`/obras/${obra.id}/financeiro`} aria-label={T.backToFinance}>
          <IconeVoltar />
        </Link>
        <div className="cabecalho-tela__texto">
          <h1>{T.title}</h1>
          <p className="cabecalho-tela__sub cabecalho-tela__titulo-curto">{obra.name}</p>
        </div>
      </header>
      <GerarRelatorio
        obraId={obra.id}
        opcoes={opcoes}
        hoje={hoje}
        plano={{ pro: plano.plano === 'pro', testeUsado: plano.testeUsado, podeAssinar: plano.podeAssinar }}
      />
    </main>
  );
}
