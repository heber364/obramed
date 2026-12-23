import type { Lancamento } from '@/domain/entities';
import { rotuloDaCategoria } from '@/domain/rules/entries';
import { money as T } from '@/i18n/pt-BR/money';
import { formatarData, hojeEmSaoPaulo } from '@/lib/dates';
import { formatarReais } from '@/lib/money';

// Pure functions that build the text of the money screens, tested in
// tests/unit/texts-money.test.ts. The words are in src/i18n/pt-BR/money.ts.
// The sign is in the text; the color only reinforces it.

/** "−R$ 1.480,00" ou "+R$ 50.000,00". */
export function valorComSinal(l: Pick<Lancamento, 'tipo' | 'valorCentavos'>): string {
  return T.signedAmount(l.tipo === 'receita', formatarReais(l.valorCentavos));
}

/** "Despesa" ou "Receita". */
export function nomeDoTipo(l: Pick<Lancamento, 'tipo'>): string {
  return l.tipo === 'receita' ? T.kind.income.title : T.kind.expense.title;
}

/**
 * O aviso depois de salvar (texto aprovado na issue 105): "Despesa de
 * R$ 1.480,00 lançada em Alvenaria." Sem etapa, "Despesa de R$ 1.480,00 lançada."
 */
export function textoDoLancado(l: Pick<Lancamento, 'tipo' | 'valorCentavos' | 'etapaNome'>): string {
  const etapa = l.tipo === 'despesa' && l.etapaNome ? l.etapaNome : null;
  return T.saved(nomeDoTipo(l), formatarReais(l.valorCentavos), etapa);
}

/** "R$ 1.480,00 · Material · 10/12/2026 · Cimento" (sem descrição, só os três primeiros). */
export function resumoDoLancamento(
  l: Pick<Lancamento, 'tipo' | 'categoria' | 'valorCentavos' | 'data' | 'descricao'>,
): string {
  return [
    T.amount(formatarReais(l.valorCentavos)),
    rotuloDaCategoria(l.tipo, l.categoria),
    formatarData(l.data),
    l.descricao,
  ]
    .filter(Boolean)
    .join(' · ');
}

/** "Ana, em 16/12/2026" ou "Em 16/12/2026" quando o nome não está mais disponível. */
export function quemEQuando(nome: string | null, instante: Date): string {
  // O instante está em UTC; a data mostrada é a de São Paulo.
  return T.whoWhen(nome, formatarData(hojeEmSaoPaulo(instante)));
}
