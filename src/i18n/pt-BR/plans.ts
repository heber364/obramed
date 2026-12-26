// Plans and billing screens (issues 75, 76, 79): the Pro invite, the free-plan
// notices, "Meu plano" and the payment screens. Prices and limits come from
// the domain as arguments, so they change in one place only.

const askOwner = 'Para usar esta função, peça ao responsável pela conta para assinar o Pro.';

export const plans = {
  proBadge: { label: 'do plano Pro', text: 'PRO' },
  viewMyPlan: 'Ver meu plano',
  payNow: 'Pagar agora',
  tryAgain: 'Tentar de novo',
  close: 'Fechar',
  notNow: 'Agora não',
  subscribePro: 'Assinar o Pro',
  startTrial: (days: number) => `Testar o Pro por ${days} dias`,
  trialNotice: {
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
    beyondFree: (count: number, limit: number) =>
      limit === 1
        ? `Você tem ${count} obras. No grátis, só a mais antiga segue editável. As outras ficam só para consulta, sem apagar nada.`
        : `Você tem ${count} obras. No grátis, só as ${limit} mais antigas seguem editáveis. As outras ficam só para consulta, sem apagar nada.`,
  },
  invites: {
    projects: {
      title: (limit: number) => `Você já tem ${limit} obras ativas`,
      text: (limit: number) =>
        `No plano grátis dá para ter até ${limit} obras ao mesmo tempo. No Pro você toca quantas obras quiser, sem pagar a mais por obra.`,
      noPermission: 'Para criar mais obras, peça ao responsável pela conta para assinar o Pro.',
    },
    photos: {
      title: (limit: number) => `Esta obra chegou a ${limit} fotos`,
      text: (limit: number) =>
        `No plano grátis cada obra guarda até ${limit} fotos. No Pro você continua registrando o dia a dia com fotos, sem esse limite.`,
      noPermission: 'Para subir mais fotos, peça ao responsável pela conta para assinar o Pro.',
    },
    stages: {
      title: 'Monte as etapas do seu jeito no Pro',
      text: 'No plano grátis a obra usa a lista padrão de etapas. No Pro você inclui, renomeia, tira e muda a ordem das etapas, para a lista ficar igual à sua obra.',
      noPermission: askOwner,
    },
    weights: {
      title: 'Defina o peso de cada etapa no Pro',
      text: 'No plano grátis o % da obra usa os pesos do modelo padrão. No Pro você decide quanto cada etapa vale no % da obra, para ele mostrar o andamento como você mede.',
      noPermission: askOwner,
    },
    expenseByStage: {
      title: 'Saiba quanto você investiu em cada etapa com o Pro',
      text: 'No plano grátis a despesa fica só com a categoria. No Pro você liga cada despesa a uma etapa da obra e vê no relatório quanto foi gasto em cada uma.',
      noPermission: askOwner,
    },
    pdf: {
      title: 'Diário da obra em PDF no Pro',
      text: 'No Pro você gera o diário da obra em PDF, com fotos, para guardar ou mandar a quem precisar. No plano grátis o dono da obra acompanha o diário pelo link.',
      noPermission: askOwner,
    },
  },
  photosLeft: (left: number) =>
    left === 1
      ? 'Falta 1 foto nesta obra no plano grátis.'
      : `Faltam ${left} fotos nesta obra no plano grátis.`,
  readOnly: 'Esta obra está só para consulta no plano grátis. Você vê tudo, mas não pode mudar nada.',
  photoLimit: 'A obra chegou ao limite de fotos do plano grátis. As fotos que já estão continuam.',
  myPlan: {
    title: 'Meu plano',
    backToProject: 'Voltar para a obra',
    status: 'Situação do plano',
    usage: 'Uso',
  },
  billing: {
    back: 'Voltar',
    summary: 'Resumo',
    errors: {
      asaas: 'Não conseguimos falar com o Asaas agora. Tente de novo em alguns minutos.',
      off: 'O pagamento ainda não está ligado nesta versão do app.',
      payer: 'Confira os dados de quem paga: nome, CPF ou CNPJ e e-mail.',
    },
    continueToPayment: 'Continuar para o pagamento',
    continueTitle: 'Continuar no Pro',
    payHow: 'Como você quer pagar?',
    payCard: 'Cartão de crédito',
    payCardText: 'Cobra sozinho a cada período. Cancele quando quiser.',
    payPix: 'Pix',
    payPixText: 'Você paga o Pix na página segura do Asaas. A cobrança chega a cada período.',
    pixData: {
      title: 'Dados de quem paga',
      note: 'O Asaas pede esses dados para emitir a cobrança. Eles não ficam guardados no OBRAMED.',
      name: 'Nome completo',
      document: 'CPF ou CNPJ',
      email: 'E-mail',
    },
    howLong: 'Por quanto tempo?',
    continueNotice: 'Você paga na página segura do Asaas, nosso parceiro de pagamento.',
    continueNoticeTrial: (date: string) =>
      `Você paga na página segura do Asaas, nosso parceiro de pagamento. O cartão fica salvo e a primeira cobrança só acontece em ${date}.`,
    subscribeNotice: 'Você paga na página segura do Asaas, nosso parceiro de pagamento, com cartão ou Pix.',
    keepPro: 'Manter o Pro',
    cancelTrial: 'Cancelar o teste',
    cancelSubscription: 'Cancelar assinatura',
    payTitle: 'Pagar o Pro',
    payNotice: (price: string) =>
      `Você paga ${price} na página segura do Asaas, nosso parceiro de pagamento, com Pix ou cartão. Lá ele pede o seu CPF ou CNPJ para a cobrança.`,
  },
  trial: {
    title: 'Teste o Pro por 14 dias',
    intro:
      'Você começa agora, sem cartão e sem pagar nada. No fim dos 14 dias você escolhe como continuar, com cartão ou Pix. Se não continuar, sua conta volta para o grátis, sem perder nada.',
    summary: 'Resumo do teste',
    today: 'Hoje',
    todayAmount: 'R$ 0,00',
    trialUntil: 'Teste até',
    card: 'Cartão',
    cardNotNeeded: 'Não precisa',
    reminders: 'Avisos',
    remindersDates: (first: string, second: string) => `${first} e ${second}`,
    // Only the app: the e-mail reminder is not sent yet, so the text does not promise it.
    remindersNote: 'Avisamos aqui no app 4 dias antes e 1 dia antes do fim.',
    start: 'Começar o teste',
  },
} as const;
