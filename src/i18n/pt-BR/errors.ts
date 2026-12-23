// Messages from the domain rules that reach the screen, in pt-BR (validation
// of the stage list). Developer messages (logs, thrown errors) stay in code,
// in English.

export const errors = {
  stages: {
    sumOff: (sum: number, verb: 'falta' | 'faltam' | 'passa' | 'passam', difference: number) =>
      `Soma ${sum}%: ${verb} ${difference}%. Ajuste os pesos para fechar 100%.`,
    atLeastOne: 'Cadastre pelo menos uma etapa.',
    tooMany: (max: number) => `Use até ${max} etapas.`,
  },
} as const;
