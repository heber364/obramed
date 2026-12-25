'use client';

import { IconeCalendario } from '@/app/icons';
import { money as T } from '@/i18n/pt-BR/money';
import { formatDate } from '@/lib/dates';
import { openCalendarOnDesktop } from '../../diario/date-field';

/** "Hoje, 16/12" ou "10/12/2026". */
export function dateLabel(date: string, today: string): string {
  return date === today ? T.flow.today(`${date.slice(8, 10)}/${date.slice(5, 7)}`) : formatDate(date);
}

/**
 * Entry date (bug #65). Same fix as the diary (#53): the browser's date field
 * sits invisible over the button, and the tap lands on it.
 * Opening a hidden field from code (showPicker) does not work on every phone.
 */
export function EntryDate({
  date,
  today,
  onSwitch,
}: {
  date: string;
  today: string;
  onSwitch: (isNew: string) => void;
}) {
  const label = dateLabel(date, today);
  return (
    <div className="campo-da-data">
      <span className="botao botao--secundario" aria-hidden="true">
        <IconeCalendario />
        <span>{label}</span>
      </span>
      <input
        className="campo-da-data__entrada"
        type="date"
        name="data"
        value={date}
        max="9999-12-31"
        aria-label={T.flow.dateAria(label)}
        onClick={openCalendarOnDesktop}
        onChange={(e) => onSwitch(e.currentTarget.value || today)}
      />
    </div>
  );
}
