'use client';

import type { MouseEvent, Ref } from 'react';
import { IconeCalendario } from '@/app/icons';
import { dailyLog as T } from '@/i18n/pt-BR/daily-log';
import { longDayLabel } from '@/lib/dates';

/**
 * On a computer, clicking the date field only marks the day; the calendar opens by
 * code. On a phone, tapping the field already opens the device's calendar.
 */
export function openCalendarOnDesktop(event: MouseEvent<HTMLInputElement>) {
  if (!window.matchMedia('(pointer: fine)').matches) return;
  try {
    event.currentTarget.showPicker();
  } catch {
    // Without showPicker, the person types the date in the field itself.
  }
}

/**
 * Date of the day in the diary (#14, bug #53). The browser's date field stays
 * invisible over the button: whoever taps "trocar" taps the field itself, and the
 * phone opens its calendar. Opening a hidden field by code (showPicker) does not
 * work on every phone.
 */
export function DateField({
  date,
  today,
  error,
  onSwitch,
  inputRef,
}: {
  date: string;
  today: string;
  error?: string;
  onSwitch: (isNew: string) => void;
  inputRef?: Ref<HTMLInputElement>;
}) {
  const label = longDayLabel(date, today);

  return (
    <div className="campo">
      <div className="campo-da-data">
        <span className="botao botao--secundario" aria-hidden="true">
          <IconeCalendario />
          <span>{label}</span>
          <span className="botao__trocar">{T.form.change}</span>
        </span>
        <input
          ref={inputRef}
          className="campo-da-data__entrada"
          type="date"
          name="data"
          value={date}
          max={today}
          aria-label={T.form.dateLabel(label)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'dia-erro-data' : undefined}
          onClick={openCalendarOnDesktop}
          onChange={(e) => onSwitch(e.currentTarget.value || today)}
        />
      </div>
      {error && (
        <p id="dia-erro-data" className="campo__erro">
          {error}
        </p>
      )}
    </div>
  );
}
