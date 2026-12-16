import Link from 'next/link';
import { IconeVoltar } from '@/app/icones';
import { diaEHora } from '@/lib/datas';
import { carregarHistorico } from '../../carregar';

// Histórico de uma etapa (issue #16). Só leitura: o banco não deixa editar nem
// apagar uma mudança.

export default async function HistoricoDaEtapa({
  params,
}: {
  params: Promise<{ id: string; etapaId: string }>;
}) {
  const { id, etapaId } = await params;
  const { obra, etapa, mudancas } = await carregarHistorico(id, etapaId);

  return (
    <main>
      <header className="cabecalho-tela cabecalho-tela--com-acao">
        <Link
          className="botao-icone"
          href={`/obras/${obra.id}/avanco?etapa=${etapa.id}`}
          aria-label={`Voltar para ${etapa.nome}`}
        >
          <IconeVoltar />
        </Link>
        <div className="cabecalho-tela__texto">
          <h1 className="cabecalho-tela__titulo-curto">{etapa.nome}</h1>
          <p className="cabecalho-tela__sub">Histórico · peso {etapa.peso}%</p>
        </div>
      </header>

      <div className="pilha">
        <p>Cada mudança fica guardada. O histórico não pode ser editado.</p>
        {mudancas.length === 0 ? (
          <div className="vazio">
            <p className="vazio__titulo">Nenhuma mudança ainda</p>
            <p>A etapa está em {etapa.percentualConcluido}%.</p>
          </div>
        ) : (
          <ol className="historico">
            {mudancas.map((m) => (
              <li key={m.id} className="historico__item">
                <time className="historico__quando" dateTime={m.criadoEm.toISOString()}>
                  {diaEHora(m.criadoEm)}
                </time>
                <p className="historico__mudanca">
                  {m.de}% <span aria-label="para">→</span> {m.para}%
                </p>
                {m.criadoPorNome && <p className="historico__quem">por {m.criadoPorNome}</p>}
              </li>
            ))}
          </ol>
        )}
      </div>
    </main>
  );
}
