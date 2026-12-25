import Link from 'next/link';
import { FaixaSoConsulta, LinkDeEditar, obraEstaSoConsulta } from '@/app/plans/read-only';
import { IconeEditar, IconeEquipe, IconeVoltar } from '@/app/icons';
import { weatherLabel, crewText } from '@/domain/rules/diary';
import { dailyLog as T } from '@/i18n/pt-BR/daily-log';
import { dayAndMonth, shortDayLabel } from '@/lib/dates';
import { loadDayOpen } from '../load';
import { ShareDiary } from '../share-diary';
import { OpenDayPhotos } from '../day-photos-open';
import { WeatherIcon } from '../weather-icon';
import { dayFooter, noSignup } from '../diary-helpers';

export default async function DiaryDay({ params }: { params: Promise<{ id: string; data: string }> }) {
  const { id, data } = await params;
  const { project, diaryEntry, who, photos, share } = await loadDayOpen(id, data);
  const oneOff = Math.max(0, diaryEntry.crewSize - who.length);
  const readOnly = await obraEstaSoConsulta(project.id);

  return (
    <main>
      <header className="cabecalho-tela cabecalho-tela--com-acao">
        <Link className="botao-icone" href={`/obras/${project.id}/diario`} aria-label={T.day.backToDiary}>
          <IconeVoltar />
        </Link>
        <div className="cabecalho-tela__texto">
          <h1>{shortDayLabel(diaryEntry.date)}</h1>
          <p className="cabecalho-tela__sub">{project.name}</p>
        </div>
        <ShareDiary
          projectId={project.id}
          date={diaryEntry.date}
          shortDay={dayAndMonth(diaryEntry.date)}
          {...share}
        />
      </header>
      {readOnly && <FaixaSoConsulta />}

      <div className="pilha">
        <div className="dia-resumo">
          <section className="card" aria-label={T.weather}>
            <p className="card__rotulo">{T.weather}</p>
            <p className="dia-resumo__valor">
              <WeatherIcon weather={diaryEntry.weather} />
              {weatherLabel(diaryEntry.weather)}
            </p>
          </section>
          <section className="card" aria-label={T.crew}>
            <p className="card__rotulo">{T.crew}</p>
            <p className="dia-resumo__valor">
              <IconeEquipe />
              {crewText(diaryEntry.crewSize)}
            </p>
          </section>
        </div>

        {who.length > 0 && (
          <section className="pilha pilha--estreita" aria-labelledby="dia-quem">
            <h2 id="dia-quem" className="grupo-dia__titulo">
              {T.day.whoWasOnSite}
            </h2>
            <ul className="quem-esteve">
              {who.map((p, i) => (
                <li key={i}>
                  <strong>{p.name}</strong>
                  <span>{p.jobTitle}</span>
                </li>
              ))}
              {oneOff > 0 && (
                <li>
                  <strong>{noSignup(oneOff)}</strong>
                  <span>{T.day.casualWorker(oneOff)}</span>
                </li>
              )}
            </ul>
          </section>
        )}

        {photos.length > 0 && <OpenDayPhotos projectId={project.id} photos={photos} canDelete={!readOnly} />}

        <section className="pilha pilha--estreita" aria-labelledby="dia-feito">
          <h2 id="dia-feito" className="grupo-dia__titulo">
            {T.whatWasDone}
          </h2>
          <p className="texto-do-dia">{diaryEntry.services}</p>
        </section>

        <p className="campo__ajuda">{dayFooter(diaryEntry)}</p>

        <div className="barra-acoes">
          <LinkDeEditar
            soConsulta={readOnly}
            className="botao botao--secundario"
            href={`/obras/${project.id}/diario/${diaryEntry.date}/editar`}
          >
            <IconeEditar />
            {T.day.edit}
          </LinkDeEditar>
        </div>
      </div>
    </main>
  );
}
