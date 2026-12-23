import { progress as T } from '@/i18n/pt-BR/progress';

// Small pure helpers behind the progress screens' messages (issue 16). The
// words are in src/i18n/pt-BR/progress.ts; tested in tests/unit/texts-progress.test.ts.

/** "Revestimentos, 50% feito, peso 12% da obra" or "Fundação, pronta, peso 10% da obra". */
export const rotuloDaEtapa = T.stageLabel;

/** "Revestimentos em 60%. A obra está em 63%." */
export const avisoDeAtualizada = T.stageUpdated;

/** "A obra vai de 62% para 63%." or "A obra continua em 62%." */
export function efeitoNaObra(antes: number | null, depois: number | null): string | null {
  if (antes === null || depois === null) return null;
  return antes === depois ? T.effect.stays(antes) : T.effect.changes(antes, depois);
}

/** Only the first name, so the notice fits on one line. */
function primeiroNome(nome: string | null): string | null {
  const primeiro = nome?.trim().split(/\s+/)[0];
  return primeiro ? primeiro : null;
}

/** "Paulo mudou Revestimentos para 60% agora há pouco. Confira antes de salvar." */
export function avisoDeMudouAntes(nomeDaEtapa: string, percentual: number, porNome: string | null): string {
  return T.sheet.changedBefore(primeiroNome(porNome) ?? T.sheet.someoneElse, nomeDaEtapa, percentual);
}
