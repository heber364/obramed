import Link from 'next/link';
import { IconeVoltar } from '@/app/icons';
import { dayAndTime } from '@/lib/dates';
import { progress as T } from '@/i18n/pt-BR/progress';
import { loadHistory } from '../../load';

// History of a stage (issue #16). Read only: the database does not allow editing or
// deleting a change.

export default async function StageHistory({ params }: { params: Promise<{ id: string; etapaId: string }> }) {
  const { id, etapaId: stageId } = await params;
  const { project, stage, changes } = await loadHistory(id, stageId);

  return (
    <main>
      <header className="cabecalho-tela cabecalho-tela--com-acao">
        <Link
          className="botao-icone"
          href={`/obras/${project.id}/avanco?etapa=${stage.id}`}
          aria-label={T.backTo(stage.name)}
        >
          <IconeVoltar />
        </Link>
        <div className="cabecalho-tela__texto">
          <h1 className="cabecalho-tela__titulo-curto">{stage.name}</h1>
          <p className="cabecalho-tela__sub">{T.history.subtitle(stage.weight)}</p>
        </div>
      </header>

      <div className="pilha">
        <p>{T.history.note}</p>
        {changes.length === 0 ? (
          <div className="vazio">
            <p className="vazio__titulo">{T.history.empty}</p>
            <p>{T.history.stageIsAt(stage.percentComplete)}</p>
          </div>
        ) : (
          <ol className="historico">
            {changes.map((m) => (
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
