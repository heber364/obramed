import type { Entry } from '@/domain/entities';
import { categoryLabel } from '@/domain/rules/entries';
import { money as T } from '@/i18n/pt-BR/money';
import { formatDate, todayInSaoPaulo } from '@/lib/dates';
import { formatReais } from '@/lib/money';

// Pure functions that build the text of the money screens, tested in
// tests/unit/texts-money.test.ts. The words are in src/i18n/pt-BR/money.ts.
// The sign is in the text; the color only reinforces it.

/** "−R$ 1.480,00" or "+R$ 50.000,00". */
export function signedAmount(l: Pick<Entry, 'type' | 'amountCents'>): string {
  return T.signedAmount(l.type === 'receita', formatReais(l.amountCents));
}

/** "Despesa" or "Receita". */
export function typeName(l: Pick<Entry, 'type'>): string {
  return l.type === 'receita' ? T.kind.income.title : T.kind.expense.title;
}

/**
 * The notice after saving (text approved in issue 105): "Despesa de
 * R$ 1.480,00 lançada em Alvenaria." Without a stage, "Despesa de R$ 1.480,00 lançada."
 */
export function postedText(l: Pick<Entry, 'type' | 'amountCents' | 'stageName'>): string {
  const stage = l.type === 'despesa' && l.stageName ? l.stageName : null;
  return T.saved(typeName(l), formatReais(l.amountCents), stage);
}

/** "R$ 1.480,00 · Material · 10/12/2026 · Cimento" (without a description, only the first three). */
export function entrySummary(
  l: Pick<Entry, 'type' | 'category' | 'amountCents' | 'date' | 'description'>,
): string {
  return [
    T.amount(formatReais(l.amountCents)),
    categoryLabel(l.type, l.category),
    formatDate(l.date),
    l.description,
  ]
    .filter(Boolean)
    .join(' · ');
}

/** "Ana, em 16/12/2026" or "Em 16/12/2026" when the name is no longer available. */
export function whoAndWhen(name: string | null, moment: Date): string {
  // The instant is in UTC; the date shown is the São Paulo one.
  return T.whoWhen(name, formatDate(todayInSaoPaulo(moment)));
}
