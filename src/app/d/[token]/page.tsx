import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CrewIcon } from '@/app/icons';
import { WeatherIcon } from '@/app/(app)/obras/[id]/diario/weather-icon';
import type { OwnerLinkDay } from '@/domain/entities';
import { jobTitlesText } from '@/domain/rules/day-roles';
import { weatherLabel, crewText } from '@/domain/rules/diary';
import { ownerPage as T } from '@/i18n/pt-BR/owner-link';
import { todayInSaoPaulo } from '@/lib/dates';
import { formatReais } from '@/lib/money';
import { dayBeforeValid, tokenProject } from './read';
import { cardPhotos, companyRow, publicDayLabel, updateText, photoText } from './format';

// Page the owner opens from WhatsApp (issue 15). Rendered on the server and with no
// JavaScript of its own: it works on an old phone and bad internet. The headers
// (no-referrer, noindex, no-store) come from next.config, and the per-IP limit
// from src/proxy.ts.

export const dynamic = 'force-dynamic';

interface Props {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ antes?: string | string[] }>;
}

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { token } = await params;
  const project = await tokenProject(token, dayBeforeValid((await searchParams).antes));
  if (!project) return { title: T.brand };
  return {
    title: T.metaTitle(project.project),
    openGraph: {
      title: T.metaOgTitle(project.project),
      description: T.metaOgDescription,
    },
  };
}

export default async function OwnerPage({ params, searchParams }: Props) {
  const { token } = await params;
  const before = dayBeforeValid((await searchParams).antes);
  const project = await tokenProject(token, before);
  if (!project) notFound();
  const todayValue = todayInSaoPaulo();
  const base = `/d/${token}`;
  const last = project.days.at(-1)?.date;

  return (
    <main className="pagina-publica__conteudo">
      <section className="pagina-publica__abertura">
        <p className="card__rotulo">{T.heading}</p>
        <h1 className="pagina-publica__nome">{project.project}</h1>
        <p>{companyRow(project.company, project.startDate)}</p>
        {project.updatedAt && <p className="pagina-publica__atualizado">{updateText(project.updatedAt)}</p>}
      </section>

      <div className="pilha">
        {project.percent !== null && (
          <section className="card" aria-labelledby="pronta-rotulo">
            <p className="card__rotulo" id="pronta-rotulo">
              {T.ready}
            </p>
            <p className="pagina-publica__percentual">{project.percent}%</p>
            <span
              className="progresso progresso--grande"
              role="progressbar"
              aria-labelledby="pronta-rotulo"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={project.percent}
            >
              <span className="progresso__barra" style={{ width: `${project.percent}%` }} />
            </span>
          </section>
        )}

        <section className="card card--destaque" aria-labelledby="gasto-rotulo">
          <p className="card__rotulo" id="gasto-rotulo">
            {T.spent}
          </p>
          <p className="card__numero">
            <span className="card__cifrao">{T.currency}</span>
            {formatReais(project.totalSpentCents)}
          </p>
        </section>

        <section className="pilha" aria-labelledby="diario-titulo">
          <h2 id="diario-titulo">{T.diary}</h2>
          {project.days.length === 0 && !before ? (
            <div className="vazio">
              <p className="vazio__titulo">{T.diaryEmptyTitle}</p>
              <p>{T.diaryEmpty}</p>
            </div>
          ) : (
            <ol className="pilha lista-limpa">
              {project.days.map((day) => (
                <li key={day.date}>
                  <PublicDay day={day} todayValue={todayValue} base={base} />
                </li>
              ))}
            </ol>
          )}
          {project.hasMoreDays && last && (
            <a className="botao botao--secundario" href={`${base}?antes=${last}`}>
              {T.olderDays}
            </a>
          )}
          {before && (
            <a className="card__link" href={base}>
              {T.newerDays}
            </a>
          )}
        </section>
      </div>
    </main>
  );
}

function PublicDay({
  day: day,
  todayValue: todayValue,
  base,
}: {
  day: OwnerLinkDay;
  todayValue: string;
  base: string;
}) {
  const { show: show, rest: rest } = cardPhotos(day.photos.length);
  const title = `dia-${day.date}`;
  return (
    <article className="card dia-publico" aria-labelledby={title}>
      <h3 className="card__rotulo" id={title}>
        {publicDayLabel(day.date, todayValue)}
      </h3>
      <p className="dia-publico__linha">
        <span>
          <WeatherIcon weather={day.weather} />
          {weatherLabel(day.weather)}
        </span>
        <span>
          <CrewIcon />
          {day.crewSize === 0 ? T.nobody : T.peopleOnSite(crewText(day.crewSize))}
        </span>
      </p>
      {day.jobTitles.length > 0 && (
        <p className="dia-publico__funcoes">{jobTitlesText(day.jobTitles, day.crewSize)}</p>
      )}
      <p className="dia-publico__servicos">{day.services}</p>
      {day.photos.length > 0 && (
        <ul className="dia-publico__fotos lista-limpa">
          {day.photos.slice(0, show).map((id, i) => (
            <li key={id}>
              <a href={`${base}/foto/${id}`}>
                {/* eslint-disable-next-line @next/next/no-img-element -- miniatura servida pela rota do link, sem otimizador */}
                <img
                  src={`${base}/foto/${id}/miniatura`}
                  alt={photoText(day.date, i + 1, day.photos.length)}
                  loading="lazy"
                  decoding="async"
                />
              </a>
            </li>
          ))}
          {rest > 0 && day.photos[show] && (
            <li>
              <a className="dia-publico__mais" href={`${base}/foto/${day.photos[show]}`}>
                +{rest}
                <span className="so-leitor"> {T.morePhotos}</span>
              </a>
            </li>
          )}
        </ul>
      )}
    </article>
  );
}
