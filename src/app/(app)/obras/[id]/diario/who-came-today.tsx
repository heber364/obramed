'use client';

import Link from 'next/link';
import { useState, type RefObject } from 'react';
import { IconeEditar, IconeEquipe, IconeMais, IconeMenos } from '@/app/icons';
import { MAX_CREW_SIZE } from '@/domain/rules/diary';
import { dailyLog as T } from '@/i18n/pt-BR/daily-log';
import type { FormCrew } from './load';
import { typedCrew, crewPlusOne, dayTotal, projectTotal } from './diary-helpers';

/**
 * "Quem veio hoje" in the day form (#73, D2-dia-form and D2-dia-sem-equipe).
 * The person marks who came and adds the "outros sem cadastro". The crew number
 * of the day goes along, in `crew`, equal to marked + one-off people.
 */
export function WhoCameToday({
  projectId,
  origin,
  crew,
  error,
  oneOffRef,
}: {
  projectId: string;
  /** So the crew's Back button brings the person back to this form. */
  origin: string;
  crew: FormCrew;
  error?: string;
  oneOffRef: RefObject<HTMLInputElement | null>;
}) {
  const [marked, setMarked] = useState(() => new Set(crew.marked));
  const [oneOff, setOneOff] = useState(String(crew.oneOff));
  const [announcement, setAnnouncement] = useState('');

  const inCrew = new Set(crew.members.map((p) => p.id));
  const yesterday = crew.yesterday.filter((id) => inCrew.has(id));
  const total = dayTotal(marked.size, oneOff);
  const full = total >= MAX_CREW_SIZE;
  const crewLink = `/obras/${projectId}/equipe?de=${encodeURIComponent(origin)}`;

  function mark(id: string, came: boolean) {
    setMarked((current) => {
      const next = new Set(current);
      if (came) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  function repeatYesterday() {
    setMarked(new Set(yesterday));
    setAnnouncement(T.whoCame.sameAsYesterdayMarked(yesterday.length));
  }

  function changeOneOff(step: 1 | -1) {
    const next = crewPlusOne(oneOff, step);
    setOneOff(next);
    setAnnouncement(T.unregistered(next));
  }

  return (
    <section className="quem-veio" aria-labelledby="dia-quem-rotulo">
      <div className="quem-veio__topo">
        <h2 id="dia-quem-rotulo" className="campo__rotulo">
          {T.whoCame.title}
        </h2>
        <output className="quem-veio__total" aria-live="polite">
          {projectTotal(total)}
        </output>
      </div>

      {[...marked].map((id) => (
        <input key={id} type="hidden" name="veio" value={id} />
      ))}
      <input type="hidden" name="quem_veio" value="1" />
      <input type="hidden" name="equipe" value={total} />

      {crew.members.length === 0 ? (
        <>
          <div className="card quem-veio__convite">
            <p>{T.whoCame.inviteText}</p>
            <Link
              className="botao botao--secundario"
              href={`/obras/${projectId}/equipe/nova?de=${encodeURIComponent(origin)}`}
            >
              <IconeMais />
              {T.whoCame.addPerson}
            </Link>
          </div>
          <p className="campo__ajuda">{T.whoCame.justCount}</p>
        </>
      ) : (
        <>
          {yesterday.length > 0 && (
            <button
              type="button"
              className="botao botao--secundario quem-veio__ontem"
              onClick={repeatYesterday}
            >
              <IconeEquipe />
              {T.whoCame.sameAsYesterday(yesterday.length)}
            </button>
          )}
          <ul className="quem-veio__lista">
            {crew.members.map((p) => {
              const came = marked.has(p.id);
              return (
                <li key={p.id}>
                  <label className="quem-veio__pessoa">
                    <input
                      type="checkbox"
                      checked={came}
                      disabled={!came && full}
                      onChange={(e) => mark(p.id, e.currentTarget.checked)}
                    />
                    <span className="equipe__texto">
                      <strong>{p.name}</strong>
                      <span>{p.jobTitle}</span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        </>
      )}

      <div className="quem-veio__avulsos">
        <label className="campo__rotulo" htmlFor="dia-avulsos">
          {T.whoCame.others}
        </label>
        <div className="contador">
          <button
            type="button"
            className="contador__botao"
            aria-label={T.whoCame.oneLess}
            onClick={() => changeOneOff(-1)}
            disabled={oneOff === '0' || oneOff === ''}
          >
            <IconeMenos />
          </button>
          <span className="contador__valor">
            <input
              ref={oneOffRef}
              id="dia-avulsos"
              name="avulsos"
              className="contador__numero"
              inputMode="numeric"
              pattern="[0-9]*"
              autoComplete="off"
              enterKeyHint="next"
              value={oneOff}
              aria-invalid={error ? true : undefined}
              aria-describedby={`dia-avulsos-ajuda${error ? ' dia-erro-equipe' : ''}`}
              onChange={(e) => setOneOff(typedCrew(e.currentTarget.value))}
              onBlur={() => setOneOff((v) => (v === '' ? '0' : v))}
            />
          </span>
          <button
            type="button"
            className="contador__botao"
            aria-label={T.whoCame.oneMore}
            onClick={() => changeOneOff(1)}
            disabled={full}
          >
            <IconeMais />
          </button>
        </div>
        <p id="dia-avulsos-ajuda" className="campo__ajuda">
          {T.whoCame.othersHint}
        </p>
      </div>

      <output className="so-leitor" aria-live="polite">
        {announcement}
      </output>
      {error && (
        <p id="dia-erro-equipe" className="campo__erro">
          {error}
        </p>
      )}

      {crew.members.length > 0 && (
        <Link className="quem-veio__editar" href={crewLink}>
          <IconeEditar />
          {T.whoCame.editCrew}
        </Link>
      )}
    </section>
  );
}
