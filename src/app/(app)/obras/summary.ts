// Texts and numbers of the project's home screen (specification in issue #11).
// Pure functions: the totals come from the entries (issue #12).

import { projectDay, formatDate } from '@/lib/dates';
import { formatReais } from '@/lib/money';
import { projects } from '@/i18n/pt-BR/projects';

const T = projects.summary;

/** "Dia 3 · começou em 02/09/2026", "Dia 1 · começou hoje" or "Começa em 10/09/2026". */
export function projectSubtitle(startDate: string | null, today: string): string | null {
  if (!startDate) return null;
  if (startDate > today) return T.startsOn(formatDate(startDate));
  if (startDate === today) return T.startedToday;
  return T.dayStartedOn(projectDay(startDate, today), formatDate(startDate));
}

/** A number above 10 characters uses the smaller font, to never break a line. */
export function longNumber(text: string): boolean {
  return text.length > 10;
}

export interface TotalSpent {
  number: string;
  caption: string;
  aboveExpected: boolean;
}

export function totalSpent(spentCents: number, expectedCents: number | null): TotalSpent {
  const number = formatReais(spentCents);
  const expected = expectedCents ? `R$ ${formatReais(expectedCents)}` : null;
  if (spentCents === 0) {
    return {
      number,
      caption: expected ? T.noExpenseYetWithExpected(expected) : T.noExpenseYet,
      aboveExpected: false,
    };
  }
  if (!expectedCents) return { number, caption: T.noExpected, aboveExpected: false };
  const pct = Math.round((spentCents / expectedCents) * 100);
  return {
    number,
    caption: T.percentOfExpected(pct, expected!),
    aboveExpected: spentCents > expectedCents,
  };
}

export interface Balance {
  number: string;
  negative: boolean;
  /** Screen reader text, with "menos" in place of the sign. */
  labelAccessible: string;
  caption: string;
}

export function balance(enteredCents: number, leftCents: number): Balance {
  const amount = enteredCents - leftCents;
  const number = formatReais(amount);
  const negative = amount < 0;
  const labelAccessible = `${negative ? `${T.minus} ` : ''}R$ ${number}`;
  if (enteredCents === 0 && leftCents === 0) {
    return {
      number,
      negative,
      labelAccessible,
      caption: T.balanceEmpty,
    };
  }
  if (negative) {
    return {
      number,
      negative,
      labelAccessible,
      caption: T.balanceNegative,
    };
  }
  return {
    number,
    negative,
    labelAccessible,
    caption: T.balanceInOut(formatReais(enteredCents), formatReais(leftCents)),
  };
}
