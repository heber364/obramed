import type { TipoDeLancamento } from '@/domain/entities';
import { money } from '@/i18n/pt-BR/money';
import { formatarReais } from '@/lib/money';

const T = money.flow;

// Aviso de descarte da folha do Lançar (página 16 do canvas, texto aprovado
// pelo Héber em 20/12): aparece quando a pessoa mudou algo e fecha a folha
// pelo ✕, arrastando, tocando no fundo, com Esc ou pelo voltar. As palavras
// estão em src/i18n/pt-BR/money.ts.

export const TITULO_DO_DESCARTE = T.discard.title;
export const CONTINUAR_LANCANDO = T.discard.keepGoing;
export const DESCARTAR = T.discard.discard;

const nomeDoTipo = (tipo: TipoDeLancamento) =>
  tipo === 'receita' ? money.kind.income.lower : money.kind.expense.lower;

export function textoDoDescarte({
  tipo,
  centavos,
  editando,
}: {
  tipo: TipoDeLancamento;
  centavos: number;
  editando: boolean;
}): string {
  const nome = nomeDoTipo(tipo);
  if (editando) return T.discard.editing(nome);
  return T.discard.creating(nome, centavos > 0 ? formatarReais(centavos) : null);
}

/** Título da folha: o mesmo da página própria de cada passo. */
export function tituloDaFolha(passo: 'categoria' | 'trocar' | 'valor' | 'editar', tipo?: TipoDeLancamento) {
  if (passo === 'trocar') return T.changeCategoryTitle;
  if (passo === 'editar')
    return T.editTitle(tipo === 'receita' ? money.kind.income.lower : money.kind.expense.lower);
  return T.title;
}
