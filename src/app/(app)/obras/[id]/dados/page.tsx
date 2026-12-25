import Link from 'next/link';
import { FaixaSoConsulta, LinkDeEditar, obraEstaSoConsulta } from '@/app/plans/read-only';
import { ROTA_DO_PLANO } from '@/app/plans/helpers';
import { IconeCompartilhar, IconeOk, IconeVoltar } from '@/app/icons';
import { formatDate, todayInSaoPaulo } from '@/lib/dates';
import { formatReais } from '@/lib/money';
import { findActiveProject } from '../find-project';
import { SairDaConta } from '../../../sign-out-button';
import { ArchiveProject } from './archive-project';
import { reabrirPrimeirosPassos } from '../../../primeiros-passos/actions';
import { firstSteps } from '@/i18n/pt-BR/first-steps';
import { projects } from '@/i18n/pt-BR/projects';

const T = projects.data;

export default async function ProjectData({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ salvos?: string }>;
}) {
  const { id } = await params;
  const project = await findActiveProject(id);
  const { salvos: saved } = await searchParams;
  // createdAt is an instant in UTC; the date shown is the São Paulo one.
  const readOnly = await obraEstaSoConsulta(project.id);
  const createdAt = formatDate(todayInSaoPaulo(project.createdAt));

  return (
    <main>
      <header className="cabecalho-tela cabecalho-tela--com-acao">
        <Link className="botao-icone" href={`/obras/${project.id}`} aria-label={T.backToHome}>
          <IconeVoltar />
        </Link>
        <div className="cabecalho-tela__texto">
          <h1>{T.title}</h1>
        </div>
      </header>
      {readOnly && <FaixaSoConsulta />}

      <div className="pilha">
        {saved === '1' && (
          <div className="aviso aviso--sucesso" role="status">
            <IconeOk />
            <p>{T.saved}</p>
          </div>
        )}

        <dl className="dados">
          <div>
            <dt>{T.name}</dt>
            <dd>{project.name}</dd>
          </div>
          <div>
            <dt>{T.address}</dt>
            <dd>{project.address ?? T.notInformed}</dd>
          </div>
          <div>
            <dt>{T.start}</dt>
            <dd>{project.startDate ? formatDate(project.startDate) : T.notInformed}</dd>
          </div>
          <div>
            <dt>{T.expectedValue}</dt>
            <dd>
              {project.plannedValueCents ? `R$ ${formatReais(project.plannedValueCents)}` : T.notInformed}
            </dd>
          </div>
          <div>
            <dt>{T.createdBy}</dt>
            <dd>
              {project.createdByName
                ? T.createdByOn(project.createdByName, createdAt)
                : T.createdOn(createdAt)}
            </dd>
          </div>
        </dl>

        <Link className="card__link" href={`/obras/${project.id}/link-do-dono`}>
          <IconeCompartilhar />
          {T.ownerLink}
        </Link>

        <form action={reabrirPrimeirosPassos}>
          <input type="hidden" name="obraId" value={project.id} />
          <button type="submit" className="card__link botao-texto">
            {firstSteps.title}
          </button>
        </form>

        <LinkDeEditar
          soConsulta={readOnly}
          className="botao botao--secundario"
          href={`/obras/${project.id}/dados/editar`}
        >
          {T.editData}
        </LinkDeEditar>

        <section className="secao" aria-labelledby="conta-titulo">
          <h2 id="conta-titulo">{T.account}</h2>
          <Link className="botao botao--secundario" href={ROTA_DO_PLANO}>
            {T.myPlan}
          </Link>
          <p>{T.accountHelp}</p>
          <SairDaConta />
        </section>

        <section className="zona-perigo" aria-labelledby="arquivar-titulo">
          <h2 id="arquivar-titulo">{T.archiveTitle}</h2>
          <p>{T.archiveHelp}</p>
          <ArchiveProject projectId={project.id} name={project.name} />
        </section>
      </div>
    </main>
  );
}
