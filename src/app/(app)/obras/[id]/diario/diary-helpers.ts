import type { Weather, DiaryEntry } from '@/domain/entities';
import { WEATHERS, MAX_CREW_SIZE, MAX_SERVICES_LENGTH } from '@/domain/rules/diary';
import { dailyLog as T } from '@/i18n/pt-BR/daily-log';
import { dayAndTime, dayAndMonth, isValidDate, todayInSaoPaulo, timeInSaoPaulo } from '@/lib/dates';

// Small calculations of the diary screens (#14). No React, so they can be tested. The text
// is in `@/i18n/pt-BR/daily-log`.

/** What the timeline shows for each day. Goes from the server to the screen. */
export type RowDay = Pick<DiaryEntry, 'date' | 'weather' | 'crewSize' | 'services'>;

export function rowDay(r: DiaryEntry): RowDay {
  return { date: r.date, weather: r.weather, crewSize: r.crewSize, services: r.services };
}

/** Notice after saving: "Dia 16/12 registrado." Invalid date shows nothing. */
export function savedNotice(search: { registrado?: string; atualizado?: string }): string | undefined {
  if (search.registrado && isValidDate(search.registrado))
    return T.registered(dayAndMonth(search.registrado));
  if (search.atualizado && isValidDate(search.atualizado)) return T.updated(dayAndMonth(search.atualizado));
  return undefined;
}

/** "às 17h40" on the same day as the entry; "em 16/12, 08h10" on another day. */
function when(moment: Date, date: string): string {
  return todayInSaoPaulo(moment) === date
    ? T.footer.atTime(timeInSaoPaulo(moment))
    : T.footer.onDate(dayAndTime(moment));
}

/** "Registrado por Paulo Lima às 17h40. Editado às 18h02." */
export function dayFooter(
  r: Pick<DiaryEntry, 'date' | 'createdByName' | 'createdAt' | 'updatedByName' | 'updatedAt'>,
): string {
  const recorded = T.footer.registered(r.createdByName, when(r.createdAt, r.date));
  if (!r.updatedAt) return recorded;
  const editor = r.updatedByName && r.updatedByName !== r.createdByName ? r.updatedByName : null;
  return `${recorded} ${T.footer.edited(editor, when(r.updatedAt, r.date))}`;
}

/**
 * Arrows in the weather group: right and down go to the next, left and up
 * to the previous, wrapping around. Home and End go to the ends. Other key: null.
 */
export function weatherByKey(current: Weather | undefined, key: string): Weather | null {
  const last = WEATHERS.length - 1;
  const i = WEATHERS.findIndex((c) => c.value === current);
  let next: number;
  switch (key) {
    case 'ArrowRight':
    case 'ArrowDown':
      next = i < 0 || i === last ? 0 : i + 1;
      break;
    case 'ArrowLeft':
    case 'ArrowUp':
      next = i <= 0 ? last : i - 1;
      break;
    case 'Home':
      next = 0;
      break;
    case 'End':
      next = last;
      break;
    default:
      return null;
  }
  return WEATHERS[next]?.value ?? null;
}

/** Typed crew: digits only, from 0 to 999. Empty stays empty while typing. */
export function typedCrew(text: string): string {
  const numbers = text.replace(/\D/g, '').slice(0, 3);
  if (numbers === '') return '';
  return String(Math.min(Number(numbers), MAX_CREW_SIZE));
}

/** Buttons − and +: not below 0 nor above 999. */
export function crewPlusOne(text: string, step: 1 | -1): string {
  const current = Number(typedCrew(text) || '0');
  return String(Math.min(Math.max(current + step, 0), MAX_CREW_SIZE));
}

/** "62 de 500" next to the field. */
export function lettersCount(text: string): string {
  return T.form.letterCount(text.length, MAX_SERVICES_LENGTH);
}

/** For the screen reader, only when 50 or fewer remain. */
export function lettersNotice(text: string): string {
  const missing = MAX_SERVICES_LENGTH - text.length;
  if (missing > 50) return '';
  if (missing <= 0) return T.form.limitReached;
  return missing === 1 ? T.form.oneLetterLeft : T.form.lettersLeft(missing);
}

/** Word next to the crew number. */
export function crewWord(text: string): string {
  return text === '1' ? T.whoCame.person : T.whoCame.people;
}

/** "6 na obra" at the top of "Quem veio hoje". */
export function projectTotal(total: number): string {
  return T.whoCame.total(total);
}

/**
 * Total of the day: marked + one-off people, up to 999. Empty one-off people
 * count as 0 while typing.
 */
export function dayTotal(marked: number, oneOff: string): number {
  return Math.min(marked + Number(typedCrew(oneOff) || '0'), MAX_CREW_SIZE);
}

/** "1 sem cadastro" in the list of who was on site. */
export function noSignup(n: number): string {
  return T.unregistered(n);
}
