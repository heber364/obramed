import Link from 'next/link';
import { IconeVoltar } from '@/app/icons';
import { photos as T } from '@/i18n/pt-BR/photos';
import { todayInSaoPaulo } from '@/lib/dates';
import { FaixaSoConsulta } from '@/app/plans/read-only';
import { loadPhotos } from './load';
import { ProjectPhotos } from './project-photos';

export default async function Photos({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { project, photos, plan } = await loadPhotos(id);

  return (
    <main>
      <header className="cabecalho-tela cabecalho-tela--com-acao">
        <Link className="botao-icone" href={`/obras/${project.id}`} aria-label={T.backToProject}>
          <IconeVoltar />
        </Link>
        <div className="cabecalho-tela__texto">
          <h1>{T.title}</h1>
          <p className="cabecalho-tela__sub">{project.name}</p>
        </div>
      </header>
      {plan.soConsulta && <FaixaSoConsulta />}

      <ProjectPhotos
        projectId={project.id}
        today={todayInSaoPaulo()}
        photos={photos}
        plan={{
          photoLimit: plan.limiteDeFotos,
          trialUsed: plan.testeUsado,
          canSubscribe: plan.podeAssinar,
          readOnly: plan.soConsulta,
        }}
      />
    </main>
  );
}
