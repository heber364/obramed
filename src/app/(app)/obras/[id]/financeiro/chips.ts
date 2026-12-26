import { CATEGORIES } from '@/domain/rules/entries';
import { money as T } from '@/i18n/pt-BR/money';
import type { Filter } from './load';

// Category chips of Financeiro, after "Todas". They live here so the screen and
// the loading skeleton show the same ones (issue 129).

export const CHIPS: { filter: Filter; label: string }[] = [
  ...CATEGORIES.despesa.map((c) => ({
    filter: { type: 'despesa' as const, category: c.value },
    label: c.value === 'outros' ? T.chips.otherExpenses : c.label,
  })),
  ...CATEGORIES.receita.map((c) => ({
    filter: { type: 'receita' as const, category: c.value },
    label: c.value === 'outros' ? T.chips.otherIncome : c.label,
  })),
];
