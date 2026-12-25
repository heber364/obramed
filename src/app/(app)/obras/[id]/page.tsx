import Link from 'next/link';
import { IconeAjustes, IconeCamera, IconeCompartilhar, IconeOk } from '@/app/icons';
import { AvisoDaVoltaDoAsaas, FaixaDaCobranca, lerVolta } from '@/app/plans/billing-banner';
import { FaixaSoConsulta, obraEstaSoConsulta } from '@/app/plans/read-only';
import { projectPercent, readyStagesText } from '@/domain/rules/stages';
import { todayInSaoPaulo } from '@/lib/dates';
import { longNumber, balance, projectSubtitle, totalSpent } from '../summary';
import { findActiveProjectWithSummary } from './find-project';
import { carregarPrimeirosPassos } from '../../primeiros-passos/load';
import { ListaDePrimeirosPassos } from '../../primeiros-passos/list';
import { firstSteps } from '@/i18n/pt-BR/first-steps';
import { rotasDosPassos } from '../../primeiros-passos/routes';
import { projects } from '@/i18n/pt-BR/projects';

const T = projects.home;

export default async function ProjectHome({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ criada?: string; passos?: string; plano?: string }>;
}) {
  const { id } = await params;
  const { project, summary, stages, photos: photoCount } = await findActiveProjectWithSummary(id);
  const { criada: created, passos: stepsNotice, plano: planReturn } = await searchParams;
  const back = lerVolta(planReturn);
  const readOnly = await obraEstaSoConsulta(project.id);
  const steps = await carregarPrimeirosPassos();

  const subtitle = projectSubtitle(project.startDate, todayInSaoPaulo());
  const spent = totalSpent(summary.expenseCents, project.plannedValueCents);
  const box = balance(summary.incomeCents, summary.expenseCents);
  const progress = projectPercent(stages);

  return (
    <main>
      <header className="cabecalho-tela cabecalho-tela--com-acao">
        <div className="cabecalho-tela__texto">
          <h1 className="cabecalho-tela__titulo-curto">{project.name}</h1>
          {subtitle && <p className="cabecalho-tela__sub">{subtitle}</p>}
        </div>
        <Link
          className="botao-icone"
          href={`/obras/${project.id}/link-do-dono`}
          aria-label={T.shareWithOwner}
        >
          <IconeCompartilhar />
        </Link>
        <Link className="botao-icone" href={`/obras/${project.id}/dados`} aria-label={T.projectSheet}>
          <IconeAjustes />
        </Link>
      </header>
      {readOnly ? <FaixaSoConsulta /> : <FaixaDaCobranca />}

      <div className="pilha">
        {back && <AvisoDaVoltaDoAsaas volta={back} />}

        {steps && (
          <ListaDePrimeirosPassos passos={steps} rotas={rotasDosPassos(project.id)} obraId={project.id} />
        )}

        {!steps && stepsNotice === 'fechada' && (
          <div className="aviso" role="status">
            <IconeOk />
            <div>
              <p>
                <strong>{firstSteps.dismissed}</strong>
              </p>
              <p>{firstSteps.whereToReopen}</p>
            </div>
          </div>
        )}

        {created === '1' && (
          <div className="aviso aviso--sucesso" role="status">
            <IconeOk />
            <p>{T.created}</p>
          </div>
        )}

        {progress === null ? (
          <section className="card" aria-label={T.progress}>
            <p className="card__rotulo">{T.progress}</p>
            <p className="card__numero" aria-label={T.noMeasurement}>
              —
            </p>
            <p className="card__legenda">{T.progressEmpty}</p>
            <Link className="card__link" href={`/obras/${project.id}/avanco`}>
              {T.addStages}
            </Link>
          </section>
        ) : (
          <Link className="card" href={`/obras/${project.id}/avanco`} aria-label={T.progressLink(progress)}>
            <p className="card__rotulo">{T.progress}</p>
            <p className="card__numero">{progress}%</p>
            <span className="progresso" aria-hidden="true">
              <span className="progresso__barra" style={{ width: `${progress}%` }} />
            </span>
            <p className="card__legenda">{readyStagesText(stages)}</p>
          </Link>
        )}

        <section className="card" aria-label={T.totalSpent}>
          <div className="card__topo">
            <p className="card__rotulo">{T.totalSpent}</p>
            {spent.aboveExpected && <span className="etiqueta etiqueta--alerta">{T.overExpected}</span>}
          </div>
          <p className={`card__numero${longNumber(spent.number) ? ' card__numero--longo' : ''}`}>
            <span className="card__cifrao">{T.currency}</span>
            {spent.number}
          </p>
          <p className="card__legenda">{spent.caption}</p>
        </section>

        <section className="card card--destaque" aria-label={T.balance}>
          <div className="card__topo">
            <p className="card__rotulo">{T.balance}</p>
            {box.negative && <span className="etiqueta">{T.negative}</span>}
          </div>
          <p
            className={`card__numero${longNumber(box.number) ? ' card__numero--longo' : ''}`}
            aria-label={box.labelAccessible}
          >
            {box.negative && '−'}
            <span className="card__cifrao">{T.currency}</span>
            {box.number}
          </p>
          <p className="card__legenda">{box.caption}</p>
        </section>

        <Link className="card__link" href={`/obras/${project.id}/fotos`}>
          <IconeCamera />
          {photoCount === 0 ? T.photos : T.allPhotos(photoCount)}
        </Link>
      </div>
    </main>
  );
}
