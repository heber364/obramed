'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { IconeEquipe, IconeErro } from '@/app/icons';
import { weatherLabel, crewText } from '@/domain/rules/diary';
import { dailyLog as T } from '@/i18n/pt-BR/daily-log';
import { shortDayLabel } from '@/lib/dates';
import { moreDays } from './actions';
import { WeatherIcon } from './weather-icon';
import type { RowDay } from './diary-helpers';

/**
 * Diary timeline, from the newest day to the oldest. Loads 20 more
 * days when the end of the list appears on screen; the button does the same for whoever
 * does not scroll (keyboard, screen reader).
 */
export function Timeline({
  projectId,
  today,
  initialDays,
  nextInitial,
}: {
  projectId: string;
  today: string;
  initialDays: RowDay[];
  nextInitial: string | undefined;
}) {
  const [days, setDays] = useState(initialDays);
  const [next, setNext] = useState(nextInitial);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const busy = useRef(false);

  async function load() {
    if (!next || busy.current) return;
    busy.current = true;
    setLoading(true);
    setFailed(false);
    try {
      const r = await moreDays(projectId, next);
      if (r.ok) {
        setDays((current) => [...current, ...r.days]);
        setNext(r.nextBefore);
      } else {
        setFailed(true);
      }
    } catch {
      setFailed(true);
    } finally {
      busy.current = false;
      setLoading(false);
    }
  }

  // Loads on scroll. After a failure, waits for the tap on "Tentar de novo".
  const loadOnView = useRef(load);
  useEffect(() => {
    loadOnView.current = load;
  });
  useEffect(() => {
    const target = end.current;
    if (!target || !next || failed || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver((inputs) => {
      if (inputs.some((e) => e.isIntersecting)) void loadOnView.current();
    });
    observer.observe(target);
    return () => observer.disconnect();
  }, [next, failed]);

  return (
    <div className="pilha">
      <ol className="linha-tempo" aria-label={T.timeline.label}>
        {days.map((day) => {
          const isToday = day.date === today;
          return (
            <li key={day.date} className="linha-tempo__item">
              <span
                className={`linha-tempo__marcador${isToday ? ' linha-tempo__marcador--hoje' : ''}`}
                aria-hidden="true"
              />
              <Link className="linha-tempo__dia" href={`/obras/${projectId}/diario/${day.date}`}>
                <span className="linha-tempo__topo">
                  <span className="linha-tempo__data">{shortDayLabel(day.date)}</span>
                  {isToday && <span className="etiqueta etiqueta--hoje">{T.timeline.today}</span>}
                </span>
                <span className="linha-tempo__fatos">
                  <span>
                    <WeatherIcon weather={day.weather} />
                    {weatherLabel(day.weather)}
                  </span>
                  <span>
                    <IconeEquipe />
                    {crewText(day.crewSize)}
                  </span>
                </span>
                <span className="linha-tempo__texto">{day.services}</span>
              </Link>
            </li>
          );
        })}
      </ol>

      <div ref={end}>
        {failed && (
          <div className="aviso aviso--erro" role="alert">
            <IconeErro />
            <div>
              <p className="aviso__titulo">{T.timeline.loadMoreError}</p>
              <p>{T.loadError.hint}</p>
            </div>
          </div>
        )}
        {next && (
          <button
            type="button"
            className="botao botao--secundario"
            onClick={() => void load()}
            disabled={loading}
            aria-busy={loading || undefined}
          >
            {loading ? T.timeline.loading : failed ? T.retry : T.timeline.showEarlier}
          </button>
        )}
      </div>
    </div>
  );
}
