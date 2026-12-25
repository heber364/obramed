import Link from 'next/link';
import { IconeEditar, IconeInfo, IconeMais, IconeVoltar } from '@/app/icons';
import { BotaoDoPro } from '@/app/plans/pro-button';
import { progress as T } from '@/i18n/pt-BR/progress';
import { loadProgress } from '../load';
import { StagesEditor } from './stage-editor';

// Edit stages (issue #16): name, order and weight. "Criar do zero" also opens
// this screen, with an empty row. On Free (#75) the screen only shows the default
// template: creating stages and changing weights lead to the Pro invitation.

export default async function EditStages({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { project, stages, plan } = await loadProgress(id, undefined, undefined);

  return (
    <main>
      <header className="cabecalho-tela cabecalho-tela--com-acao">
        <Link className="botao-icone" href={`/obras/${project.id}/avanco`} aria-label={T.backToProgress}>
          <IconeVoltar />
        </Link>
        <div className="cabecalho-tela__texto">
          <h1>{T.stages.title}</h1>
          <p className="cabecalho-tela__sub cabecalho-tela__titulo-curto">{project.name}</p>
        </div>
      </header>

      {plan.plano === 'pro' ? (
        <StagesEditor
          projectId={project.id}
          stages={stages.map((e) => ({
            id: e.id,
            name: e.name,
            weight: e.weight,
            percentDone: e.percentComplete,
          }))}
        />
      ) : (
        <div className="pilha">
          <div className="aviso" role="status">
            <IconeInfo />
            <div>
              <p className="aviso__titulo">{T.stages.defaultTemplate}</p>
              <p>{T.stages.defaultTemplateHint}</p>
            </div>
          </div>
          <ul className="etapas">
            {stages.map((e) => (
              <li key={e.id} className="etapas__item">
                <span className="etapas__linha">
                  <span className="etapas__nome">{e.name}</span>
                  <span className="etapas__peso">{T.weight(e.weight)}</span>
                </span>
              </li>
            ))}
          </ul>
          <div className="botoes-do-pro">
            <BotaoDoPro
              motivo="etapas"
              rotulo={T.stages.newStage}
              icone={<IconeMais />}
              testeUsado={plan.testeUsado}
              podeAssinar={plan.podeAssinar}
            />
            <BotaoDoPro
              motivo="pesos"
              rotulo={T.stages.weights}
              icone={<IconeEditar />}
              testeUsado={plan.testeUsado}
              podeAssinar={plan.podeAssinar}
            />
          </div>
        </div>
      )}
    </main>
  );
}
