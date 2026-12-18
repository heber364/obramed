import type { LinhaPorEtapa } from '@/dominio/regras/despesa-por-etapa';

// Textos do card "Despesas de [mês]" da tela do relatório (issue 105). Funções
// puras, testadas em tests/unit/resumo-do-relatorio.test.ts.

/** 284 → "28,4%". */
export function percentualDoResumo(decimos: number): string {
  return `${Math.floor(decimos / 10)},${decimos % 10}%`;
}

/** "1 lançamento", "3 lançamentos". */
export function lancamentosDoResumo(quantidade: number): string {
  return `${quantidade} ${quantidade === 1 ? 'lançamento' : 'lançamentos'}`;
}

/** O nome da linha por etapa: "Reboco (arquivada)" quando a etapa foi arquivada. */
export function nomeDaLinhaDeEtapa(l: Pick<LinhaPorEtapa, 'nome' | 'arquivada'>): string {
  return l.arquivada ? `${l.nome} (arquivada)` : l.nome;
}

/** O texto embaixo do período: no Pro, o PDF traz também os totais por etapa. */
export function textoDoPdf(pro: boolean): string {
  return pro
    ? 'O PDF traz os totais por categoria e por etapa e a lista de lançamentos do período. Não traz as fotos dos comprovantes.'
    : 'O PDF traz os totais por categoria e a lista de lançamentos do período. Não traz as fotos dos comprovantes.';
}
