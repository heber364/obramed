import { progress as T } from '@/i18n/pt-BR/progress';

// Small pure helpers behind the progress screens' messages (issue 16). The
// words are in src/i18n/pt-BR/progress.ts; tested in tests/unit/texts-progress.test.ts.

/** "Revestimentos, 50% feito, peso 12% da obra" or "Fundação, pronta, peso 10% da obra". */
export const stageLabel = T.stageLabel;

/** "Revestimentos em 60%. A obra está em 63%." */
export const updatedNotice = T.stageUpdated;

/** "A obra vai de 62% para 63%." or "A obra continua em 62%." */
export function projectEffect(before: number | null, after: number | null): string | null {
  if (before === null || after === null) return null;
  return before === after ? T.effect.stays(before) : T.effect.changes(before, after);
}

/** Only the first name, so the notice fits on one line. */
function firstName(name: string | null): string | null {
  const first = name?.trim().split(/\s+/)[0];
  return first ? first : null;
}

/** "Paulo mudou Revestimentos para 60% agora há pouco. Confira antes de salvar." */
export function changedBeforeNotice(stageName: string, percent: number, byName: string | null): string {
  return T.sheet.changedBefore(firstName(byName) ?? T.sheet.someoneElse, stageName, percent);
}
