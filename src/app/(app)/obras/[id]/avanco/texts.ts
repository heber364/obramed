// Textos da tela de avanço (especificação no comentário de design da issue #16).
// Funções puras, testadas em tests/unit/texts-progress.test.ts.

/** "Revestimentos, 50% feito, peso 12% da obra" ou "Fundação, pronta, peso 10% da obra". */
export function rotuloDaEtapa(nome: string, percentual: number, peso: number): string {
  const feito = percentual === 100 ? 'pronta' : `${percentual}% feito`;
  return `${nome}, ${feito}, peso ${peso}% da obra`;
}

/** "Revestimentos em 60%. A obra está em 63%." */
export function avisoDeAtualizada(nome: string, percentual: number, obra: number | null): string {
  return obra === null ? `${nome} em ${percentual}%.` : `${nome} em ${percentual}%. A obra está em ${obra}%.`;
}

/** "A obra vai de 62% para 63%." ou "A obra continua em 62%." */
export function efeitoNaObra(antes: number | null, depois: number | null): string | null {
  if (antes === null || depois === null) return null;
  if (antes === depois) return `A obra continua em ${antes}%.`;
  return `A obra vai de ${antes}% para ${depois}%.`;
}

/** Só o primeiro nome, para o aviso caber numa linha. */
function primeiroNome(nome: string | null): string | null {
  const primeiro = nome?.trim().split(/\s+/)[0];
  return primeiro ? primeiro : null;
}

/** "Paulo mudou Revestimentos para 60% agora há pouco. Confira antes de salvar." */
export function avisoDeMudouAntes(nomeDaEtapa: string, percentual: number, porNome: string | null): string {
  const quem = primeiroNome(porNome) ?? 'Outra pessoa';
  return `${quem} mudou ${nomeDaEtapa} para ${percentual}% agora há pouco. Confira antes de salvar.`;
}
