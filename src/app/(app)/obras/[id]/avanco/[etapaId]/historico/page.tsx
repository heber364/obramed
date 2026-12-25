import Link from 'next/link';
import { IconeVoltar } from '@/app/icons';
import { dayAndTime } from '@/lib/dates';
import { progress as T } from '@/i18n/pt-BR/progress';
import { carregarHistorico } from '../../load';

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
          aria-label={T.backTo(etapa.name)}
        >
          <IconeVoltar />
        </Link>
        <div className="cabecalho-tela__texto">
          <h1 className="cabecalho-tela__titulo-curto">{etapa.name}</h1>
          <p className="cabecalho-tela__sub">{T.history.subtitle(etapa.weight)}</p>
        </div>
      </header>

      <div className="pilha">
        <p>{T.history.note}</p>
        {mudancas.length === 0 ? (
          <div className="vazio">
            <p className="vazio__titulo">{T.history.empty}</p>
            <p>{T.history.stageIsAt(etapa.percentComplete)}</p>
          </div>
        ) : (
          <ol className="historico">
            {mudancas.map((m) => (
              <li key={m.id} className="historico__item">
                <time className="historico__quando" dateTime={m.createdAt.toISOString()}>
                  {dayAndTime(m.createdAt)}
                </time>
                <p className="historico__mudanca">
                  {m.from}% <span aria-label={T.history.to}>→</span> {m.to}%
                </p>
                {m.createdByName && <p className="historico__quem">{T.history.by(m.createdByName)}</p>}
              </li>
            ))}
          </ol>
        )}
      </div>
    </main>
  );
}
