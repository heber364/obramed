// Notices of the Pro trial at the top of Início (issue 204). Marketing may change the day 13 and
// day 14 texts: each one is a single line here.
export const trialNotice = {
  label: 'Teste do Pro',
  close: 'Fechar aviso',
  continueOnPro: 'Continuar no Pro',
  subscribe: 'Assinar o Pro',
  day10: {
    title: (days: number) => `Faltam ${days} dias`,
    text: 'No Pro você toca quantas obras quiser, guarda mais fotos, liga cada despesa a uma etapa e ajusta etapas e pesos.',
  },
  day13: {
    title: (date: string) => `Acaba amanhã, ${date}`,
    text: 'Amanhã sua conta volta para o grátis. Continue no Pro para seguir com obras sem limite, mais fotos, despesas por etapa e etapas do seu jeito.',
  },
  day14: {
    title: 'Acaba hoje',
    text: 'Hoje é o último dia do Pro. Amanhã sua conta volta para o grátis, sem apagar nada.',
  },
  ended: {
    title: 'Seu teste do Pro acabou',
    text: 'Sua conta voltou para o grátis. Nada foi apagado.',
  },
  overLimit: (projects: number, limit: number) =>
    limit === 1
      ? `Você tem ${projects} obras. No grátis, só a mais antiga segue editável. As outras ficam só para consulta, sem apagar nada.`
      : `Você tem ${projects} obras. No grátis, só as ${limit} mais antigas seguem editáveis. As outras ficam só para consulta, sem apagar nada.`,
} as const;
