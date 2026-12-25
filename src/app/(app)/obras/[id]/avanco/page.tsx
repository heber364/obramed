import Link from 'next/link';
import { IconeAvanco, IconeEditar, IconeOk } from '@/app/icons';
import { BotaoDoPro } from '@/app/plans/pro-button';
import { FaixaSoConsulta } from '@/app/plans/read-only';
import { readyStagesText } from '@/domain/rules/stages';
import { progress as T } from '@/i18n/pt-BR/progress';
import { loadProgress, urlId } from './load';
import { StageSheet } from './stage-sheet';
import { updatedNotice, stageLabel } from './notices';

// Physical progress of the project (issue #16). The update sheet opens with
// ?etapa=[id], so the phone's Back button closes the sheet.

export default async function Progress({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ etapa?: string; atualizada?: string; criadas?: string; salvas?: string }>;
}) {
  const { id } = await params;
  const search = await searchParams;
  const { project, stages, percent, open, updated, variation, plan } = await loadProgress(
    id,
    urlId(search.etapa),
    urlId(search.atualizada),
  );
  const base = `/obras/${project.id}/avanco`;

  return (
    <main>
      <header className="cabecalho-tela cabecalho-tela--com-acao">
        <div className="cabecalho-tela__texto">
          <h1>{T.title}</h1>
          <p className="cabecalho-tela__sub cabecalho-tela__titulo-curto">{project.name}</p>
        </div>
        {stages.length > 0 && !plan.soConsulta && (
          <Link
            className="botao-icone"
            href={`${base}/etapas`}
            aria-label={plan.plano === 'pro' ? T.editStages : T.viewStages}
          >
            <IconeEditar />
          </Link>
        )}
      </header>
      {plan.soConsulta && <FaixaSoConsulta />}

      <div className="pilha">
        {search.criadas && stages.length > 0 && (
          <div className="aviso aviso--sucesso" role="status">
            <IconeOk />
            <p>{T.stagesCreated(stages.length)}</p>
          </div>
        )}
        {search.salvas === '1' && (
          <div className="aviso aviso--sucesso" role="status">
            <IconeOk />
            <p>{T.stagesSaved}</p>
          </div>
        )}
        {updated && (
          <div className="aviso aviso--sucesso" role="status">
            <IconeOk />
            <p>{updatedNotice(updated.name, updated.percentComplete, percent)}</p>
          </div>
        )}

        {stages.length === 0 ? (
          <div className="vazio vazio--avanco">
            <span className="vazio__icone">
              <IconeAvanco />
            </span>
            <p className="vazio__titulo">{T.empty.title}</p>
            <p>{T.empty.intro}</p>
            <p>{plan.plano === 'pro' ? T.empty.startPro : T.empty.startFree}</p>
            {!plan.soConsulta && (
              <Link className="botao" href={`${base}/modelo`}>
                {T.empty.useTemplate}
              </Link>
            )}
            {plan.soConsulta ? null : plan.plano === 'pro' ? (
              <Link className="botao botao--secundario" href={`${base}/etapas`}>
                {T.empty.fromScratch}
              </Link>
            ) : (
              <BotaoDoPro
                motivo="etapas"
                rotulo={T.empty.fromScratch}
                testeUsado={plan.testeUsado}
                podeAssinar={plan.podeAssinar}
              />
            )}
          </div>
        ) : (
          <>
            <section className="card" aria-label={T.card.label}>
              <div className="card__topo">
                <p className="card__rotulo">{T.card.ready}</p>
                <p className="card__legenda">{readyStagesText(stages)}</p>
              </div>
              <p className="card__numero card__numero--avanco">{percent ?? 0}%</p>
              <div
                className="progresso progresso--grossa"
                role="progressbar"
                aria-label={T.card.ready}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={percent ?? 0}
              >
                <div className="progresso__barra" style={{ width: `${percent ?? 0}%` }} />
              </div>
              {variation && <p className="card__legenda">{variation}</p>}
            </section>

            <ul className="etapas">
              {stages.map((e) => {
                const ready = e.percentComplete === 100;
                const classes = ['etapas__item', e.id === updated?.id ? 'etapas__item--destaque' : '']
                  .filter(Boolean)
                  .join(' ');
                const content = (
                  <>
                    <span className="etapas__linha">
                      <span className="etapas__texto">
                        <span className="etapas__nome">{e.name}</span>
                        <span className="etapas__peso">{T.weight(e.weight)}</span>
                      </span>
                      {ready ? (
                        <span className="etiqueta etiqueta--sucesso">
                          <IconeOk />
                          {T.card.stageReady}
                        </span>
                      ) : (
                        <span className="etapas__valor">{e.percentComplete}%</span>
                      )}
                    </span>
                    {!ready && (
                      <span className="progresso progresso--fina" aria-hidden="true">
                        <span className="progresso__barra" style={{ width: `${e.percentComplete}%` }} />
                      </span>
                    )}
                  </>
                );
                return (
                  <li key={e.id}>
                    {plan.soConsulta ? (
                      <div id={`etapa-${e.id}`} className={classes}>
                        {content}
                      </div>
                    ) : (
                      <Link
                        id={`etapa-${e.id}`}
                        className={classes}
                        href={`${base}?etapa=${e.id}`}
                        scroll={false}
                        aria-label={stageLabel(e.name, e.percentComplete, e.weight)}
                      >
                        {content}
                      </Link>
                    )}
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>

      {open && !plan.soConsulta && (
        <StageSheet
          key={`${open.id}-${open.percentComplete}`}
          projectId={project.id}
          stage={{
            id: open.id,
            name: open.name,
            weight: open.weight,
            percentComplete: open.percentComplete,
          }}
          stages={stages.map((e) => ({ id: e.id, weight: e.weight, percentComplete: e.percentComplete }))}
        />
      )}
    </main>
  );
}
