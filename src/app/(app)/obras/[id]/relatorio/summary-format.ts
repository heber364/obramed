import type { StageRow } from '@/domain/rules/expense-by-stage';
import { report as T } from '@/i18n/pt-BR/report';

// Functions of the "Despesas de [mês]" card of the report screen (issue 105); the text
// is in src/i18n/pt-BR/report.ts. Tested in tests/unit/report-summary.test.ts.

/** 284 → "28,4%". */
export function summaryPercent(tenths: number): string {
  return `${Math.floor(tenths / 10)},${tenths % 10}%`;
}

/** "1 lançamento", "3 lançamentos". */
export function summaryEntries(quantity: number): string {
  return T.summary.entries(quantity);
}

/** The per-stage row name: "Reboco (arquivada)" when the stage was archived. */
export function stageRowName(l: Pick<StageRow, 'name' | 'archived'>): string {
  return l.archived ? T.summary.archivedStage(l.name) : l.name;
}

/** The text under the period: on Pro, the PDF also brings the per-stage totals. */
export function pdfText(pro: boolean): string {
  return pro ? T.pdfNote.pro : T.pdfNote.free;
}
