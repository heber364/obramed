// Pro billing text that comes from the domain rules (`plan-notices.ts` and
// `my-plan.ts`): the choice of payment, the Pix screen, the banners and
// notices, and the "Meu plano" screen sentences. They were written by
// marketing (issue 79, 18/12). Prices and dates come in as arguments, already
// formatted ("R$ 79,90", "01/01/2027").

export const billing = {
  choice: {
    title: 'Escolha como pagar o Pro',
    annual: { label: 'Anual', text: 'R$ 799 por ano. Você economiza R$ 159,80, o mesmo que dois meses.' },
    monthly: { label: 'Mensal', text: 'R$ 79,90 por mês. Cancele quando quiser.' },
    button: 'Continuar',
  },

  trial: {
    withCard: (price: string, date: string) =>
      'Você cadastra o cartão agora, na página segura do Asaas, nosso parceiro de pagamento. ' +
      'O OBRAMED não vê o número do seu cartão. ' +
      `A primeira cobrança de ${price} só acontece em ${date}. ` +
      'Cancele antes e não paga nada.',
    withPix: (price: string, date: string) =>
      `Você começa agora, sem cartão. Em ${date}, no fim do teste, aparece aqui no app um Pix de ` +
      `${price} para continuar no Pro. Se não pagar, sua conta volta para o grátis, sem perder nada.`,
  },

  cancel: {
    trialTitle: 'Cancelar o teste do Pro?',
    trialText: (date: string, trialDays: number) =>
      `Você não será cobrado. O Pro continua até ${date}, o fim dos ${trialDays} dias, e depois sua conta volta para o grátis, sem perder nada.`,
    subscriptionTitle: 'Cancelar a assinatura do Pro?',
    subscriptionText: (date: string) =>
      `O Pro vale até ${date}, o fim do período pago. Depois sua conta volta para o grátis, sem perder nada.`,
    confirmation: (date: string) => `Assinatura cancelada. O Pro vale até ${date}.`,
  },

  pix: {
    title: 'Pague com Pix',
    text: 'Copie o código ou leia o QR code no app do seu banco. Quando o pagamento for confirmado, o Pro continua sem você fazer mais nada.',
    copy: 'Copiar código Pix',
    copied: 'Código copiado',
  },

  banner: {
    backToFree: 'Sua conta voltou para o plano grátis. Nada foi apagado.',
    overdue: (date: string) =>
      `Não conseguimos receber o pagamento do Pro. Pague por Pix ou cartão até ${date} para continuar no Pro.`,
    pixReady: (price: string, date: string) =>
      `Seu Pix de ${price} está pronto. Pague até ${date} para continuar no Pro.`,
    trialEndsPix: (end: string, price: string) =>
      `Seu teste do Pro termina em ${end}. Nesse dia aparece aqui o Pix de ${price} para continuar no Pro.`,
    trialEndsNoCard: (end: string) =>
      `Seu teste do Pro termina em ${end}. Para continuar no Pro, assine antes. Sem isso, sua conta volta para o grátis, sem cobrança.`,
    trialEndsCard: (end: string, price: string) =>
      `Seu teste do Pro termina em ${end}. Nesse dia cobramos ${price} no cartão que você cadastrou.`,
  },

  comeBack: {
    unfinishedPro: 'O pagamento não foi concluído. Nada mudou no seu plano.',
    unfinishedFree: 'O cartão não foi cadastrado, então o teste não começou. Você continua no plano grátis.',
    trialStarted: (date: string) => `Pronto, o teste do Pro começou. Ele vai até ${date}.`,
    cardSaved: (price: string, date: string) =>
      `Cartão salvo. A primeira cobrança de ${price} é em ${date}, depois do fim do teste.`,
    paidPix: (date: string) => `Pagamento recebido. Seu Pro está ativo até ${date}.`,
    activeCard: (price: string, date: string) =>
      `Sua assinatura do Pro está ativa. A próxima cobrança de ${price} é em ${date}.`,
    waiting: 'Recebemos sua volta do Asaas. Assim que ele confirmar, o Pro aparece aqui.',
  },

  myPlan: {
    notOwner: 'Só o responsável pela conta pode mudar o plano.',
    labels: {
      trial: 'Em teste',
      pro: 'Pro',
      overdue: 'Atrasado',
      cancelled: 'Cancelado',
    },
    sentence: {
      free: 'Você está no plano grátis.',
      trialPix: (date: string, price: string) =>
        `Em ${date} aparece aqui o Pix de ${price} para continuar no Pro.`,
      trialNoCard: (date: string) =>
        `Você não será cobrado. Em ${date} sua conta volta para o grátis, a não ser que você assine o Pro.`,
      trialCard: (price: string, date: string) => `A primeira cobrança de ${price} é em ${date}.`,
      trialEndsToday: (charge: string) => `O teste do Pro termina hoje. ${charge}`,
      trialDays: (days: number, charge: string) =>
        `Teste do Pro: ${days === 1 ? 'falta 1 dia' : `faltam ${days} dias`}. ${charge}`,
      proPix: (date: string, price: string) =>
        `Você está no Pro. Em ${date} aparece aqui o Pix de ${price} da próxima cobrança.`,
      proCard: (price: string, date: string) => `Você está no Pro. Próxima cobrança de ${price} em ${date}.`,
      overdue: (date: string) =>
        `Não conseguimos receber o pagamento do Pro. Pague até ${date} para continuar no Pro.`,
      cancelled: (date: string) =>
        `Você cancelou o Pro. Ele vale até ${date} e depois sua conta volta para o grátis.`,
    },
    button: {
      subscribe: 'Assinar o Pro',
      startTrial: (days: number) => `Testar o Pro por ${days} dias`,
      cancelTrial: 'Cancelar o teste',
      cancel: 'Cancelar assinatura',
      payNow: 'Pagar agora',
      resubscribe: 'Voltar a assinar',
    },
    usage: {
      activeProjects: 'Obras ativas',
      activeProjectsPro: (count: number) => `${count}, sem limite`,
      activeProjectsFree: (count: number, limit: number) => `${count} de ${limit}`,
      photos: 'Fotos',
      photosPro: 'sem limite por obra',
      photosFree: (limit: number) => `até ${limit} por obra`,
      photoSpace: 'Espaço de fotos da conta',
      photoSpaceOf: (used: string, quota: number) => `${used} de ${quota} MB`,
      lessThanOneMb: 'menos de 1 MB',
      megabytes: (mb: number) => `${mb} MB`,
    },
  },

  /** The item the Asaas checkout shows on the payment page and on the invoice. */
  checkoutItem: {
    name: 'OBRAMED Pro',
    yearly: 'Plano Pro, por ano',
    monthly: 'Plano Pro, por mês',
  },
} as const;
