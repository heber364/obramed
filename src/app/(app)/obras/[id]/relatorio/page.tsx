import Link from 'next/link';
import { IconeVoltar } from '@/app/icones';
import { planoDaTela } from '@/app/planos/carregar';
import { exigirSessao } from '@/auth/exigir-sessao';
import { dados } from '@/infra/dados';
import { deslocarMes, hojeEmSaoPaulo, mesDe, nomeDoMes, nomeDoMesMinusculo } from '@/lib/datas';
import { buscarObraAtiva } from '../buscar-obra';
import { GerarRelatorio, type OpcaoDePeriodo } from './gerar-relatorio';

// Relatório em PDF (issue #12): escolher o período e gerar. O PDF sai da rota
// ./pdf, no servidor.

export default async function Relatorio({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const obra = await buscarObraAtiva(id);
  const sessao = await exigirSessao();
  const plano = await dados().naEmpresa(sessao, (repos) => planoDaTela(repos, obra.id));
  const hoje = hojeEmSaoPaulo();
  const mes = mesDe(hoje);
  const anterior = deslocarMes(mes, -1);
  const opcoes: OpcaoDePeriodo[] = [
    { valor: 'mes', rotulo: nomeDoMes(mes), detalhe: 'este mês', noAviso: `de ${nomeDoMesMinusculo(mes)}` },
    { valor: 'mes-anterior', rotulo: nomeDoMes(anterior), noAviso: `de ${nomeDoMesMinusculo(anterior)}` },
    { valor: 'inicio', rotulo: 'Desde o início da obra', noAviso: 'da obra inteira' },
    { valor: 'datas', rotulo: 'Escolher datas', noAviso: 'do período' },
  ];

  return (
    <main>
      <header className="cabecalho-tela cabecalho-tela--com-acao">
        <Link
          className="botao-icone"
          href={`/obras/${obra.id}/financeiro`}
          aria-label="Voltar para Financeiro"
        >
          <IconeVoltar />
        </Link>
        <div className="cabecalho-tela__texto">
          <h1>Relatório</h1>
          <p className="cabecalho-tela__sub cabecalho-tela__titulo-curto">{obra.nome}</p>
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
