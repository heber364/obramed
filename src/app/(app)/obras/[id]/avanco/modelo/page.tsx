import { requireEditableProject } from '@/app/plans/read-only';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { BackIcon } from '@/app/icons';
import { SINGLE_STOREY_HOUSE_TEMPLATE, weightSum } from '@/domain/rules/stages';
import { progress as T } from '@/i18n/pt-BR/progress';
import { loadProgress } from '../load';
import { UseTemplate } from './use-template';

// Preview of the single-story house template (issue #16). "Usar estas etapas" creates the 12
// stages at 0% and goes back to progress.

export default async function SingleStoryHouseTemplate({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { project, stages } = await loadProgress(id, undefined, undefined);
  // Read-only project on Free (#75): this screen only serves to change.
  await requireEditableProject(project.id);
  const base = `/obras/${project.id}/avanco`;
  // A project that already has stages does not use the template again.
  if (stages.length > 0) redirect(base);

  return (
    <main>
      <header className="cabecalho-tela cabecalho-tela--com-acao">
        <Link className="botao-icone" href={base} aria-label={T.backToProgress}>
          <BackIcon />
        </Link>
        <div className="cabecalho-tela__texto">
          <h1>{T.template.title}</h1>
          <p className="cabecalho-tela__sub cabecalho-tela__titulo-curto">{project.name}</p>
        </div>
      </header>

      <div className="pilha">
        <p>
          {T.template.intro(SINGLE_STOREY_HOUSE_TEMPLATE.length, weightSum(SINGLE_STOREY_HOUSE_TEMPLATE))}
        </p>
        <ol className="etapas etapas--previa">
          {SINGLE_STOREY_HOUSE_TEMPLATE.map((e) => (
            <li key={e.name} className="etapas__linha etapas__item--previa">
              <span className="etapas__nome">{e.name}</span>
              <span className="etapas__peso">{T.weight(e.weight)}</span>
            </li>
          ))}
        </ol>
        <UseTemplate projectId={project.id} />
      </div>
    </main>
  );
}
