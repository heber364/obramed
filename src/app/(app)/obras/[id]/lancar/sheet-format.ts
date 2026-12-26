import type { EntryType } from '@/domain/entities';
import { money } from '@/i18n/pt-BR/money';
import { formatReais } from '@/lib/money';

const T = money.flow;

// Discard notice of the Post sheet (canvas page 16, text approved
// by Héber on 20/12): shown when the person changed something and closes the sheet
// with the ✕, by dragging, tapping the backdrop, with Esc or with back. The words
// are in src/i18n/pt-BR/money.ts.

export const DISCARD_TITLE = T.discard.title;
export const CONTINUE_POSTING = T.discard.keepGoing;
export const DISCARD = T.discard.discard;

const typeName = (type: EntryType) =>
  type === 'receita' ? money.kind.income.lower : money.kind.expense.lower;

export function discardText({
  type,
  cents,
  editing,
}: {
  type: EntryType;
  cents: number;
  editing: boolean;
}): string {
  const name = typeName(type);
  if (editing) return T.discard.editing(name);
  return T.discard.creating(name, cents > 0 ? formatReais(cents) : null);
}

/** Sheet title: the same as the own page of each step. */
export function sheetTitle(step: 'categoria' | 'trocar' | 'valor' | 'editar', type?: EntryType) {
  if (step === 'trocar') return T.changeCategoryTitle;
  if (step === 'editar')
    return T.editTitle(type === 'receita' ? money.kind.income.lower : money.kind.expense.lower);
  return T.title;
}
