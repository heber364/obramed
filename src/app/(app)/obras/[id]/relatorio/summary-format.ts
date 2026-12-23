import type { LinhaPorEtapa } from '@/domain/rules/expense-by-stage';
import { report as T } from '@/i18n/pt-BR/report';

// Funções do card "Despesas de [mês]" da tela do relatório (issue 105); o texto
// fica em src/i18n/pt-BR/report.ts. Testadas em tests/unit/report-summary.test.ts.

/** 284 → "28,4%". */
export function percentualDoResumo(decimos: number): string {
  return `${Math.floor(decimos / 10)},${decimos % 10}%`;
}

/** "1 lançamento", "3 lançamentos". */
export function lancamentosDoResumo(quantidade: number): string {
  return T.summary.entries(quantidade);
}

/** O nome da linha por etapa: "Reboco (arquivada)" quando a etapa foi arquivada. */
export function nomeDaLinhaDeEtapa(l: Pick<LinhaPorEtapa, 'nome' | 'arquivada'>): string {
  return l.arquivada ? T.summary.archivedStage(l.nome) : l.nome;
}

/** O texto embaixo do período: no Pro, o PDF traz também os totais por etapa. */
export function textoDoPdf(pro: boolean): string {
  return pro ? T.pdfNote.pro : T.pdfNote.free;
}
