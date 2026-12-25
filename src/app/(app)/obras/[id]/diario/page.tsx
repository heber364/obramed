import { FaixaSoConsulta, LinkDeEditar, obraEstaSoConsulta } from '@/app/plans/read-only';
import { IconeDiario, IconeEditar, IconeMais, IconeOk } from '@/app/icons';
import { dailyLog as T } from '@/i18n/pt-BR/daily-log';
import { todayInSaoPaulo } from '@/lib/dates';
import { loadDiary } from './load';
import { Timeline } from './timeline';
import { savedNotice, rowDay } from './diary-helpers';

export default async function Diary({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ registrado?: string; atualizado?: string }>;
}) {
  const { id } = await params;
  const { project, page: diaryPage } = await loadDiary(id);
  const notice = savedNotice(await searchParams);
  const today = todayInSaoPaulo();
  const empty = diaryPage.entries.length === 0;
  const todayRecorded = diaryPage.entries[0]?.date === today;
  const todayHref = `/obras/${project.id}/diario/hoje`;
  const readOnly = await obraEstaSoConsulta(project.id);

  return (
    <main>
      <header className="cabecalho-tela">
        <h1>{T.title}</h1>
        <p className="cabecalho-tela__sub">{project.name}</p>
      </header>
      {readOnly && <FaixaSoConsulta />}

      <div className="pilha">
        {notice && (
          <div className="aviso aviso--sucesso" role="status">
            <IconeOk />
            <p>{notice}</p>
          </div>
        )}

        {empty ? (
          <div className="vazio">
            <span className="vazio__icone">
              <IconeDiario />
            </span>
            <p className="vazio__titulo">{T.empty.title}</p>
            <p>{T.empty.hint}</p>
            <LinkDeEditar soConsulta={readOnly} className="botao" href={todayHref}>
              <IconeMais />
              {T.registerToday}
            </LinkDeEditar>
          </div>
        ) : (
          <>
            {!todayRecorded && (
              <div className="aviso aviso--hoje">
                <IconeDiario />
                <p>{T.noEntryToday}</p>
              </div>
            )}
            <Timeline
              projectId={project.id}
              today={today}
              initialDays={diaryPage.entries.map(rowDay)}
              nextInitial={diaryPage.nextBefore}
            />
            <div className="barra-acoes barra-acoes--sobre-barra-inferior">
              {todayRecorded ? (
                <LinkDeEditar soConsulta={readOnly} className="botao botao--secundario" href={todayHref}>
                  <IconeEditar />
                  {T.editToday}
                </LinkDeEditar>
              ) : (
                <LinkDeEditar soConsulta={readOnly} className="botao botao--secundario" href={todayHref}>
                  <IconeMais />
                  {T.registerToday}
                </LinkDeEditar>
              )}
            </div>
          </>
        )}
      </div>
    </main>
  );
}
