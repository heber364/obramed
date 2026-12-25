import { ownerPage as T } from '@/i18n/pt-BR/owner-link';
import { dayAndTime, todayInSaoPaulo, longDayLabel, weekdayAndDate } from '@/lib/dates';

// Small pure helpers for the owner page (issue 15). The words are in
// src/i18n/pt-BR/owner-link.ts. No React, to test.

/** "Updated today, 16/12, at 17h40" or "Updated on 15/12, at 09h00". */
export function updateText(updatedAt: Date, now: Date = new Date()): string {
  const [day, hour] = dayAndTime(updatedAt).split(', ');
  const isToday = todayInSaoPaulo(updatedAt) === todayInSaoPaulo(now);
  return T.updated(isToday, day ?? '', hour ?? '');
}

/** "Today · Tuesday, 16/12", "Yesterday · Monday, 15/12" or "Sunday, 14/12". */
export function publicDayLabel(data: string, todayValue: string): string {
  return longDayLabel(data, todayValue);
}

/** Alternative text of the photo: "Photo of Tuesday, 16/12". */
export function photoText(data: string, position: number, total: number): string {
  const day = weekdayAndDate(data);
  return T.photoAlt(`${day.charAt(0).toLowerCase()}${day.slice(1)}`, position, total);
}

/**
 * How many photos appear on the day card and how many stay in the "+N" block.
 * Up to 4 all appear; with more, 3 and the block.
 */
export function cardPhotos(total: number): { show: number; rest: number } {
  if (total <= 4) return { show: total, rest: 0 };
  return { show: 3, rest: total - 3 };
}

/** "Project of Lima Construções · started on 02/09/2026". */
export function companyRow(company: string, start: string | null): string {
  if (!start) return T.company(company);
  return T.companyStarted(company, `${start.slice(8, 10)}/${start.slice(5, 7)}/${start.slice(0, 4)}`);
}
