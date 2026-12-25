'use client';

import Link from 'next/link';
import { unstable_rethrow } from 'next/navigation';
import { useActionState, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { IconeAlerta, IconeErro, IconeFechar, IconeVoltar } from '@/app/icons';
import type { Weather } from '@/domain/entities';
import { WEATHERS, MAX_SERVICES_LENGTH } from '@/domain/rules/diary';
import { dailyLog as T } from '@/i18n/pt-BR/daily-log';
import { dayAndMonth } from '@/lib/dates';
import { dayHasEntry, photosOfDate, saveDay, type DayState } from './actions';
import { DateField } from './date-field';
import type { ScreenPhoto } from '../fotos/photo-helpers';
import type { FormCrew } from './load';
import { DayPhotos, serverPhotosForDate } from './day-photos';
import { WeatherIcon } from './weather-icon';
import { WhoCameToday } from './who-came-today';
import { lettersNotice, weatherByKey, lettersCount, type RowDay } from './diary-helpers';

interface State extends DayState {
  /** It did not reach the server or the server failed. What was typed stays. */
  failure?: boolean;
  attempt: number;
}

/**
 * Day form (#14). Without `edit`, it records a new day; with it, it edits the entry
 * of that day. The crew of the day is "Quem veio hoje" (#73) and the photos are
 * uploaded right away by "Fotos do dia" (#72). Every field keeps its value in state,
 * so nothing is lost if the submit fails.
 */
export function DayForm({
  projectId,
  projectName,
  today,
  edit,
  crew,
  photos,
}: {
  projectId: string;
  projectName: string;
  today: string;
  edit?: RowDay;
  /** Who is in the crew and who came, for "Quem veio hoje" (#73). */
  crew: FormCrew;
  /** Photos the day already has (#72). */
  photos: ScreenPhoto[];
}) {
  const [date, setDate] = useState(edit?.date ?? today);
  const [weather, setWeather] = useState<Weather | undefined>(edit?.weather);
  const [services, setServices] = useState(edit?.services ?? '');
  const [busy, setBusy] = useState<string>();
  const [uploadingPhoto, setPhotoUploading] = useState(false);
  // Photos of the date picked after opening (new day only, issue 145).
  const [fetchedPhotos, setFetchedPhotos] = useState<{ date: string; photos: ScreenPhoto[] }>({
    date: today,
    photos,
  });

  const dateRef = useRef<HTMLInputElement>(null);
  const weatherRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const crewRef = useRef<HTMLInputElement>(null);
  const servicesRef = useRef<HTMLTextAreaElement>(null);
  const lastQuery = useRef<string>(undefined);

  const [state, send, sending] = useActionState(
    async (previous: State, form: FormData): Promise<State> => {
      const attempt = previous.attempt + 1;
      try {
        return { ...(await saveDay({}, form)), attempt };
      } catch (error) {
        // The redirect after saving arrives as a Next exception: let it through.
        unstable_rethrow(error);
        return { failure: true, attempt };
      }
    },
    { attempt: 0 },
  );

  // After a submit with a field error, focus goes to the first wrong field.
  useEffect(() => {
    const errors = state.errors;
    if (!errors) return;
    if (errors.date) dateRef.current?.focus();
    else if (errors.weather) weatherRefs.current[0]?.focus();
    else if (errors.crew) crewRef.current?.focus();
    else if (errors.services) servicesRef.current?.focus();
  }, [state]);

  async function switchDate(isNew: string) {
    setDate(isNew);
    setBusy(undefined);
    lastQuery.current = isNew;
    // New day: the photos shown belong to the picked date, so load that date's own.
    if (!edit && isNew !== fetchedPhotos.date) {
      void photosOfDate(projectId, isNew).then(
        (photos) => {
          if (lastQuery.current === isNew) setFetchedPhotos({ date: isNew, photos });
        },
        () => {
          // No answer: the date shows no photos and the server still links only what is sent.
        },
      );
    }
    if (isNew === edit?.date) return;
    try {
      const has = await dayHasEntry(projectId, isNew);
      // Only the answer for the last chosen date counts.
      if (lastQuery.current === isNew && has) setBusy(isNew);
    } catch {
      // Without an answer, the server checks again when saving.
    }
  }

  function keyOnWeather(event: KeyboardEvent<HTMLDivElement>) {
    const next = weatherByKey(weather, event.key);
    if (!next) return;
    event.preventDefault();
    setWeather(next);
    weatherRefs.current[WEATHERS.findIndex((c) => c.value === next)]?.focus();
  }

  const busyDay = (busy ?? state.dayAlreadyRecorded) === date && date !== edit?.date ? date : undefined;
  const errors = state.errors ?? {};
  const generalError = state.failure ? T.saveFailedTryAgain : busyDay ? undefined : state.error;
  const backTo = edit ? `/obras/${projectId}/diario/${edit.date}` : `/obras/${projectId}/diario`;
  const weatherChosen = WEATHERS.findIndex((c) => c.value === weather);

  return (
    <main>
      <header className="cabecalho-tela cabecalho-tela--com-acao">
        <Link className="botao-icone" href={backTo} aria-label={T.form.backWithoutSaving}>
          <IconeVoltar />
        </Link>
        <div className="cabecalho-tela__texto">
          <h1>{edit ? T.form.editTitle : T.title}</h1>
          <p className="cabecalho-tela__sub">{projectName}</p>
        </div>
        <Link className="botao-icone" href={backTo} aria-label={T.form.closeWithoutSaving}>
          <IconeFechar />
        </Link>
      </header>

      <form action={send} noValidate aria-busy={sending || undefined} className="pilha">
        {generalError && (
          <div className="aviso aviso--erro" role="alert">
            <IconeErro />
            <p>{generalError}</p>
          </div>
        )}

        <input type="hidden" name="obraId" value={projectId} />
        {edit && <input type="hidden" name="dataOriginal" value={edit.date} />}
        <input type="hidden" name="clima" value={weather ?? ''} />

        <fieldset className="pilha" disabled={sending}>
          <legend className="so-leitor">{T.form.legend}</legend>

          <DateField
            date={date}
            today={today}
            error={errors.date}
            onSwitch={(isNew) => void switchDate(isNew)}
            inputRef={dateRef}
          />

          {busyDay && (
            <div className="aviso aviso--alerta" role="alert">
              <IconeAlerta />
              <div className="pilha pilha--estreita">
                <p>{T.dayTaken(dayAndMonth(busyDay))}</p>
                <Link className="botao botao--secundario" href={`/obras/${projectId}/diario/${busyDay}`}>
                  {T.form.openDay(dayAndMonth(busyDay))}
                </Link>
              </div>
            </div>
          )}

          <div className="campo">
            <p className="campo__rotulo" id="dia-clima-rotulo">
              {T.weather}
            </p>
            <div
              className={`clima${errors.weather ? ' clima--erro' : ''}`}
              role="radiogroup"
              aria-labelledby="dia-clima-rotulo"
              aria-required="true"
              aria-invalid={errors.weather ? true : undefined}
              aria-describedby={errors.weather ? 'dia-erro-clima' : undefined}
              onKeyDown={keyOnWeather}
            >
              {WEATHERS.map((option, i) => {
                const chosen = option.value === weather;
                const focusable = chosen || (weatherChosen < 0 && i === 0);
                return (
                  <button
                    key={option.value}
                    ref={(el) => {
                      weatherRefs.current[i] = el;
                    }}
                    type="button"
                    role="radio"
                    aria-checked={chosen}
                    tabIndex={focusable ? 0 : -1}
                    className="clima__opcao"
                    onClick={() => setWeather(option.value)}
                  >
                    <WeatherIcon weather={option.value} />
                    {option.label}
                  </button>
                );
              })}
            </div>
            {errors.weather && (
              <p id="dia-erro-clima" className="campo__erro">
                {errors.weather}
              </p>
            )}
          </div>

          <WhoCameToday
            projectId={projectId}
            origin={edit?.date ?? 'hoje'}
            crew={crew}
            oneOffRef={crewRef}
            {...(errors.crew && { error: errors.crew })}
          />

          <div className="campo">
            <div className="campo__topo">
              <label className="campo__rotulo" htmlFor="dia-servicos">
                {T.whatWasDone}
              </label>
              <span className="campo__ajuda" aria-hidden="true">
                {lettersCount(services)}
              </span>
            </div>
            <textarea
              ref={servicesRef}
              id="dia-servicos"
              name="servicos"
              className="campo__entrada"
              rows={3}
              maxLength={MAX_SERVICES_LENGTH}
              placeholder={T.form.servicesPlaceholder}
              value={services}
              aria-required="true"
              aria-invalid={errors.services ? true : undefined}
              aria-describedby={errors.services ? 'dia-erro-servicos' : undefined}
              onChange={(e) => setServices(e.currentTarget.value)}
            />
            <p className="so-leitor" aria-live="polite">
              {lettersNotice(services)}
            </p>
            {errors.services && (
              <p id="dia-erro-servicos" className="campo__erro">
                {errors.services}
              </p>
            )}
          </div>
        </fieldset>

        {/* Fora do fieldset: a foto que está subindo continua enquanto o dia salva. */}
        <DayPhotos
          projectId={projectId}
          date={date}
          photos={serverPhotosForDate({
            followsTheDay: edit !== undefined,
            loaded: photos,
            fetched: fetchedPhotos,
            date,
          })}
          onChangeUpload={setPhotoUploading}
        />

        <div className="barra-acoes">
          <button
            type="submit"
            className="botao"
            disabled={sending || uploadingPhoto || busyDay !== undefined}
            aria-busy={sending || undefined}
          >
            {sending
              ? T.form.saving
              : uploadingPhoto
                ? T.form.uploadingPhotos
                : state.failure
                  ? T.retry
                  : T.form.save}
          </button>
        </div>
      </form>
    </main>
  );
}
