// Screen text of the project list, the project shell (home, tab bar, error
// screens), the project data screens and the sign-out button, in pt-BR. Text
// with a value in it is a function.

export const projects = {
  /** The welcome screen shown to an account with no project yet. */
  welcome: {
    title: 'Olá!',
  },

  form: {
    create: {
      title: 'Nova obra',
      sub: 'Leva menos de um minuto.',
      submit: 'Criar obra',
      submitting: 'Criando obra…',
      failureTitle: 'Não deu para criar a obra',
    },
    edit: {
      title: 'Editar obra',
      submit: 'Salvar alterações',
      submitting: 'Salvando…',
      failureTitle: 'Não deu para salvar as alterações',
    },
    backToData: 'Voltar para os dados da obra',
    archivedNotice: 'Obra arquivada. Os dados continuam guardados.',
    failureBody: 'Confira a internet e tente de novo. O que você digitou continua aqui.',
    nameLabel: 'Nome da obra',
    namePlaceholder: 'Ex.: Casa Rua das Acácias',
    nameHelp: 'Como vocês chamam a obra no dia a dia.',
    startLabel: 'Início da obra',
    startHelp: 'Hoje vem marcado. Pode ser uma data passada.',
    optionalDivider: 'Opcional · dá para preencher depois',
    addressLabel: 'Endereço',
    expectedValueLabel: 'Valor previsto (R$)',
    expectedValueHelp: 'Para comparar com o total gasto.',
    seeProjects: 'Ver as obras',
    archiveOne: 'Arquivar uma obra',
    discardTitle: 'Descartar as alterações?',
    discardBody: 'O que você mudou nesta tela não fica salvo.',
    discard: 'Descartar',
    keepEditing: 'Continuar editando',
    errors: {
      nameRequired: 'Informe o nome da obra.',
      nameTooLong: 'Use até 200 letras no nome.',
      invalidDate: 'Escolha uma data válida.',
      addressTooLong: 'Use até 200 letras no endereço.',
      valueFormat: 'Use só números, como 250.000,00.',
      valuePositive: 'Informe um valor maior que zero ou deixe em branco.',
    },
  },

  actions: {
    checkRedField: 'Confira o campo em vermelho.',
    checkRedFields: (count: number) => `Confira os ${count} campos em vermelho.`,
    notFound: 'Essa obra não está mais aqui.',
  },

  /** Numbers and captions of the project home. */
  summary: {
    startsOn: (date: string) => `Começa em ${date}`,
    startedToday: 'Dia 1 · começou hoje',
    dayStartedOn: (day: number, date: string) => `Dia ${day} · começou em ${date}`,
    noExpenseYet: 'Nenhuma despesa ainda',
    noExpenseYetWithExpected: (expected: string) => `Nenhuma despesa ainda · previsto ${expected}`,
    noExpected: 'Sem valor previsto',
    percentOfExpected: (percent: number, expected: string) => `${percent}% dos ${expected} previstos`,
    minus: 'menos',
    balanceEmpty: 'Lance a primeira receita ou despesa para o saldo aparecer.',
    balanceNegative: 'Saiu mais do que entrou. Faltam receitas lançadas?',
    balanceInOut: (came: string, went: string) => `Entrou R$ ${came} · saiu R$ ${went}`,
  },

  home: {
    shareWithOwner: 'Compartilhar com o dono',
    projectSheet: 'Ficha da obra',
    created: 'Obra criada. Agora é só lançar.',
    progress: 'Avanço da obra',
    noMeasurement: 'sem medição',
    progressEmpty: 'O avanço aparece quando as etapas forem cadastradas.',
    addStages: 'Cadastrar etapas',
    progressLink: (percent: number) => `Avanço da obra, ${percent}%`,
    totalSpent: 'Total gasto',
    overExpected: 'Acima do previsto',
    balance: 'Saldo',
    negative: 'Negativo',
    currency: 'R$',
    photos: 'Fotos da obra',
    allPhotos: (count: number) => `Todas as fotos · ${count}`,
  },

  bar: {
    label: 'Telas da obra',
    home: 'Início',
    finance: 'Financeiro',
    entry: 'Lançar',
    entryLabel: 'Lançar despesa ou receita',
    diary: 'Diário',
    progress: 'Avanço',
  },

  error: {
    heading: 'Erro ao abrir a obra',
    title: 'Não deu para abrir a obra',
    body: 'Pode ser a internet do canteiro. Nada do que você lançou se perdeu.',
    retry: 'Tentar de novo',
  },

  loading: {
    heading: 'Carregando a obra',
    status: 'Carregando a obra…',
  },

  notFound: {
    heading: 'Obra não encontrada',
    title: 'Essa obra não está mais aqui',
    body: 'Ela foi arquivada ou o endereço está errado.',
    seeProjects: 'Ver minhas obras',
  },

  data: {
    backToHome: 'Voltar para o início',
    title: 'Dados da obra',
    saved: 'Dados da obra salvos.',
    name: 'Nome',
    address: 'Endereço',
    start: 'Início',
    expectedValue: 'Valor previsto',
    createdBy: 'Criada por',
    notInformed: 'Não informado',
    createdByOn: (name: string, date: string) => `${name}, em ${date}`,
    createdOn: (date: string) => `Em ${date}`,
    ownerLink: 'Link do dono',
    editData: 'Editar dados',
    account: 'Sua conta',
    myPlan: 'Meu plano',
    accountHelp: 'Para entrar com outro login ou deixar o aparelho com outra pessoa.',
    archiveTitle: 'Arquivar obra',
    archiveHelp:
      'Use quando a obra terminar. Ela sai da tela inicial e o link do dono deixa de abrir. Nada é apagado.',
  },

  archive: {
    open: 'Arquivar obra',
    dialogTitle: 'Arquivar esta obra?',
    dialogBody: (name: string) => `A ${name} sai da tela inicial e o link do dono da obra para de abrir.`,
    dialogKept: 'Lançamentos, diário e fotos continuam guardados.',
    failure: 'Não deu para arquivar. Tente de novo.',
    submit: 'Arquivar obra',
    submitting: 'Arquivando…',
    cancel: 'Cancelar',
  },

  signOut: {
    button: 'Sair da conta',
    header: 'Sair',
    signingOut: 'Saindo…',
  },
} as const;
