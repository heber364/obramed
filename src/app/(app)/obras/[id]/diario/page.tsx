import { ReadOnlyBanner, EditLink, projectIsReadOnly } from '@/app/plans/read-only';
import { DiaryIcon, EditIcon, PlusIcon, CheckIcon } from '@/app/icons';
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
  const readOnly = await projectIsReadOnly(project.id);

  return (
    <main>
      <header className="cabecalho-tela">
        <h1>{T.title}</h1>
        <p className="cabecalho-tela__sub">{project.name}</p>
      </header>
      {readOnly && <ReadOnlyBanner />}

      <div className="pilha">
        {notice && (
          <div className="aviso aviso--sucesso" role="status">
            <CheckIcon />
            <p>{notice}</p>
          </div>
        )}

        {empty ? (
          <div className="vazio">
            <span className="vazio__icone">
              <DiaryIcon />
            </span>
            <p className="vazio__titulo">{T.empty.title}</p>
            <p>{T.empty.hint}</p>
            <EditLink readOnly={readOnly} className="botao" href={todayHref}>
              <PlusIcon />
              {T.registerToday}
            </EditLink>
          </div>
        ) : (
          <>
            {!todayRecorded && (
              <div className="aviso aviso--hoje">
                <DiaryIcon />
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
                <EditLink readOnly={readOnly} className="botao botao--secundario" href={todayHref}>
                  <EditIcon />
                  {T.editToday}
                </EditLink>
              ) : (
                <EditLink readOnly={readOnly} className="botao botao--secundario" href={todayHref}>
                  <PlusIcon />
                  {T.registerToday}
                </EditLink>
              )}
            </div>
          </>
        )}
      </div>
    </main>
  );
}
