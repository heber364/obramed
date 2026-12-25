// Calendar dates (no time) travel as YYYY-MM-DD text. Instants are stored
// in UTC and shown in the São Paulo time zone.

import { labels } from '@/i18n/pt-BR/labels';

export const TIME_ZONE = 'America/Sao_Paulo';

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Today in the São Paulo time zone, as YYYY-MM-DD. */
export function todayInSaoPaulo(now: Date = new Date()): string {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(now);
}

/** true if the text is a YYYY-MM-DD date that exists on the calendar. */
export function isValidDate(text: string): boolean {
  const m = ISO_DATE.exec(text);
  if (!m) return false;
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day;
}

/** "2026-09-02" → "02/09/2026". */
export function formatDate(iso: string): string {
  const m = ISO_DATE.exec(iso);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
}

/** The project day number: the start date is day 1. */
export function projectDay(start: string, today: string): number {
  const days = (Date.parse(`${today}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86_400_000;
  return Math.max(1, Math.floor(days) + 1);
}

const ISO_MONTH = /^(\d{4})-(\d{2})$/;
const MONTH_NAMES = labels.dates.months;
const WEEKDAYS_SHORT = labels.dates.weekdaysShort;
const WEEKDAYS_LONG = labels.dates.weekdaysLong;

/** true if the text is a YYYY-MM month. */
export function isValidMonth(text: string): boolean {
  const m = ISO_MONTH.exec(text);
  return m !== null && Number(m[2]) >= 1 && Number(m[2]) <= 12;
}

/** "2026-12-16" → "2026-12". */
export function monthOf(date: string): string {
  return date.slice(0, 7);
}

/** First and last day of the month, for filtering: "2026-02" → 2026-02-01 to 2026-02-28. */
export function monthBounds(month: string): { from: string; to: string } {
  const [year, m] = month.split('-').map(Number) as [number, number];
  const last = new Date(Date.UTC(year, m, 0)).getUTCDate();
  return { from: `${month}-01`, to: `${month}-${String(last).padStart(2, '0')}` };
}

/** Moves `n` months forward (or back, when n is negative). */
export function shiftMonth(month: string, n: number): string {
  const [year, m] = month.split('-').map(Number) as [number, number];
  const d = new Date(Date.UTC(year, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

/** "2026-12" → "Dezembro 2026". */
export function monthName(month: string): string {
  const [year, m] = month.split('-').map(Number) as [number, number];
  return `${MONTH_NAMES[m - 1] ?? ''} ${year}`;
}

/** "2026-12" → "dezembro", for sentences like "Nada lançado em dezembro". */
export function lowercaseMonthName(month: string): string {
  return (MONTH_NAMES[Number(month.slice(5, 7)) - 1] ?? '').toLowerCase();
}

/** List group heading: "Hoje · 16/12", "Ontem · 15/12" or "Sex · 12/12". */
export function dayGroupLabel(date: string, today: string): string {
  const ddmm = `${date.slice(8, 10)}/${date.slice(5, 7)}`;
  if (date === today) return labels.dates.today(ddmm);
  const days = (Date.parse(`${today}T00:00:00Z`) - Date.parse(`${date}T00:00:00Z`)) / 86_400_000;
  if (days === 1) return labels.dates.yesterday(ddmm);
  const weekday = WEEKDAYS_SHORT[new Date(`${date}T00:00:00Z`).getUTCDay()] ?? '';
  return labels.dates.weekdayAndDay(weekday, ddmm);
}

/**
 * The instant today started in São Paulo. Brazil has had no daylight saving
 * time since 2019, so the day starts at 03:00 UTC.
 */
export function startOfDayInSaoPaulo(now: Date = new Date()): Date {
  return new Date(`${todayInSaoPaulo(now)}T00:00:00-03:00`);
}

/** "16/12, 17h40" in the São Paulo time zone. */
export function dayAndTime(instant: Date): string {
  const parts = new Intl.DateTimeFormat('pt-BR', {
    timeZone: TIME_ZONE,
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(instant);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? '';
  return `${part('day')}/${part('month')}, ${part('hour')}h${part('minute')}`;
}

/** "2026-12-15" → "15/12". */
export function dayAndMonth(date: string): string {
  return `${date.slice(8, 10)}/${date.slice(5, 7)}`;
}

/** Diary day on the timeline: "Seg · 15/12". */
export function shortDayLabel(date: string): string {
  const weekday = WEEKDAYS_SHORT[new Date(`${date}T00:00:00Z`).getUTCDay()] ?? '';
  return labels.dates.weekdayAndDay(weekday, dayAndMonth(date));
}

/** "Terça, 16/12". */
export function weekdayAndDate(date: string): string {
  const weekday = WEEKDAYS_LONG[new Date(`${date}T00:00:00Z`).getUTCDay()] ?? '';
  return `${weekday}, ${dayAndMonth(date)}`;
}

/** Date button of the form: "Hoje · Terça, 16/12", "Ontem · Segunda, 15/12" or "Domingo, 14/12". */
export function longDayLabel(date: string, today: string): string {
  const text = weekdayAndDate(date);
  if (date === today) return labels.dates.today(text);
  const days = (Date.parse(`${today}T00:00:00Z`) - Date.parse(`${date}T00:00:00Z`)) / 86_400_000;
  return days === 1 ? labels.dates.yesterday(text) : text;
}

/** Time in the São Paulo time zone, as on the project plate: "17h40". */
export function timeInSaoPaulo(moment: Date): string {
  const parts = new Intl.DateTimeFormat('pt-BR', {
    timeZone: TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(moment);
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
  return `${part('hour')}h${part('minute')}`;
}
