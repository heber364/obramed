import type { Entry } from '@/domain/entities';
import { categoryLabel } from '@/domain/rules/entries';
import { money as T } from '@/i18n/pt-BR/money';
import { formatDate, todayInSaoPaulo } from '@/lib/dates';
import { formatReais } from '@/lib/money';

// Pure functions that build the text of the money screens, tested in
// tests/unit/texts-money.test.ts. The words are in src/i18n/pt-BR/money.ts.
// The sign is in the text; the color only reinforces it.

/** "−R$ 1.480,00" ou "+R$ 50.000,00". */
export function valorComSinal(l: Pick<Entry, 'type' | 'amountCents'>): string {
  return T.signedAmount(l.type === 'receita', formatReais(l.amountCents));
}

/** "Despesa" ou "Receita". */
export function nomeDoTipo(l: Pick<Entry, 'type'>): string {
  return l.type === 'receita' ? T.kind.income.title : T.kind.expense.title;
}

/**
 * O aviso depois de salvar (texto aprovado na issue 105): "Despesa de
 * R$ 1.480,00 lançada em Alvenaria." Sem etapa, "Despesa de R$ 1.480,00 lançada."
 */
export function textoDoLancado(l: Pick<Entry, 'type' | 'amountCents' | 'stageName'>): string {
  const etapa = l.type === 'despesa' && l.stageName ? l.stageName : null;
  return T.saved(nomeDoTipo(l), formatReais(l.amountCents), etapa);
}

/** "R$ 1.480,00 · Material · 10/12/2026 · Cimento" (sem descrição, só os três primeiros). */
export function resumoDoLancamento(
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

/** "Ana, em 16/12/2026" ou "Em 16/12/2026" quando o nome não está mais disponível. */
export function quemEQuando(nome: string | null, instante: Date): string {
  // O instante está em UTC; a data mostrada é a de São Paulo.
  return T.whoWhen(nome, formatDate(todayInSaoPaulo(instante)));
}
