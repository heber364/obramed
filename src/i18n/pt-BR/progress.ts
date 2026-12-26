// Progress screens (issue 16): stages, the update sheet, history and the
// template preview. Text only; the logic that picks a message stays with
// the screens.

export const progress = {
  title: 'Avanço',
  loading: 'Carregando o avanço…',
  loadError: {
    title: 'Não deu para carregar o avanço',
    hint: 'Pode ser a internet. As etapas continuam guardadas.',
    retry: 'Tentar de novo',
  },
  backToProgress: 'Voltar para o avanço',
  backTo: (stageName: string) => `Voltar para ${stageName}`,
  saving: 'Salvando…',
  cancel: 'Cancelar',
  weight: (percent: number) => `peso ${percent}%`,

  // Progress page
  editStages: 'Editar etapas',
  viewStages: 'Ver etapas',
  stagesCreated: (count: number) =>
    `${count} etapas criadas. Toque numa etapa para dizer quanto já foi feito.`,
  stagesSaved: 'Etapas salvas.',
  empty: {
    title: 'Ainda sem etapas',
    intro: 'O % da obra sai das etapas: cada uma tem um peso, e você diz quanto dela já foi feito.',
    startPro: 'Comece pelo modelo de casa térrea, com 12 etapas e pesos prontos. Dá para mudar tudo depois.',
    startFree: 'Comece pelo modelo de casa térrea, com 12 etapas e pesos prontos.',
    useTemplate: 'Usar modelo de casa térrea',
    fromScratch: 'Criar do zero',
  },
  card: {
    label: 'Avanço da obra',
    ready: 'Obra pronta',
    stageReady: 'Pronta',
  },
  stageLabel: (name: string, percent: number, weight: number) =>
    `${name}, ${percent === 100 ? 'pronta' : `${percent}% feito`}, peso ${weight}% da obra`,
  stageUpdated: (name: string, percent: number, project: number | null) =>
    project === null ? `${name} em ${percent}%.` : `${name} em ${percent}%. A obra está em ${project}%.`,
  effect: {
    stays: (percent: number) => `A obra continua em ${percent}%.`,
    changes: (before: number, after: number) => `A obra vai de ${before}% para ${after}%.`,
  },

  // Stage list (free plan) and editor
  stages: {
    title: 'Etapas',
    defaultTemplate: 'Modelo padrão de casa térrea',
    defaultTemplateHint: 'Você atualiza o % de cada etapa normalmente, de 5 em 5 ou digitando.',
    newStage: 'Nova etapa',
    weights: 'Pesos',
  },
  editor: {
    intro: 'Toque nas setas para mudar a ordem. Uma etapa já começada só sai se você confirmar.',
    legend: 'Etapas da obra',
    ordinal: (position: number) => `${position}ª`,
    stageN: (position: number) => `Etapa ${position}`,
    up: (name: string) => `Subir ${name}`,
    down: (name: string) => `Descer ${name}`,
    nameLabel: (ordinal: string) => `Nome da ${ordinal} etapa`,
    namePlaceholder: 'Nome da etapa',
    weightLabel: (name: string) => `Peso de ${name}, em %`,
    remove: (name: string) => `Tirar ${name}`,
    add: 'Adicionar etapa',
    sum: 'Soma dos pesos',
    save: 'Salvar etapas',
    saveFailed: 'Não deu para salvar as etapas. Tente de novo.',
    movedTo: (name: string, ordinal: string) => `${name} agora é a ${ordinal}.`,
    added: 'Etapa nova no fim da lista.',
    removed: (name: string) => `${name} saiu da lista.`,
    removeTitle: (name: string) => `Tirar ${name}?`,
    removeBody: (percent: number, weight: number) =>
      `Ela está em ${percent}% e conta ${weight}% da obra. O histórico fica guardado.`,
    removeConfirm: 'Tirar etapa',
  },

  // Template preview
  template: {
    title: 'Casa térrea',
    intro: (count: number, sum: number) =>
      `${count} etapas com pesos que somam ${sum}%. Todas começam em 0%, e dá para mudar nomes, ordem e pesos depois.`,
    use: 'Usar estas etapas',
    createFailed: 'Não deu para criar as etapas. Tente de novo.',
  },

  // Update sheet
  sheet: {
    subtitle: (weight: number, was: number) => `peso ${weight}% da obra · estava em ${was}%`,
    closeWithoutSaving: 'Fechar sem salvar',
    changedBefore: (who: string, stage: string, percent: number) =>
      `${who} mudou ${stage} para ${percent}% agora há pouco. Confira antes de salvar.`,
    someoneElse: 'Outra pessoa',
    less: (step: number) => `Menos ${step}%`,
    more: (step: number) => `Mais ${step}%`,
    sliderLabel: (stage: string) => `Quanto de ${stage} está feito`,
    sliderValue: (percent: number) => `${percent}% feito`,
    typeValue: 'Ou digite o valor',
    typeError: 'Digite um número de 0 a 100.',
    saveFailed: (percent: number) => `Não deu para salvar. A etapa continua em ${percent}%. Tente de novo.`,
    save: (percent: number) => `Salvar ${percent}%`,
    history: 'Ver histórico da etapa',
  },

  // History
  history: {
    subtitle: (weight: number) => `Histórico · peso ${weight}%`,
    note: 'Cada mudança fica guardada. O histórico não pode ser editado.',
    empty: 'Nenhuma mudança ainda',
    stageIsAt: (percent: number) => `A etapa está em ${percent}%.`,
    to: 'para',
    by: (name: string) => `por ${name}`,
  },

  // Messages from the server actions and form checks
  errors: {
    noProject: 'Essa obra não está mais aqui.',
    changedMeanwhile:
      'Outra pessoa mudou as etapas agora há pouco. Abra a tela de novo para ver a lista atual.',
    noStage: 'Essa etapa não está mais aqui.',
    alreadyHasStages: 'Essa obra já tem etapas.',
    onlyPro: 'Criar etapas e mudar pesos é do plano Pro.',
    checkStages: 'Confira as etapas.',
    saveFailed: 'Não deu para salvar. Tente de novo.',
    nameRequired: 'Dê um nome para a etapa.',
    nameTooLong: (max: number) => `Use até ${max} letras no nome.`,
    weightRange: 'O peso vai de 0 a 100.',
    tooManyStages: (max: number) => `Use até ${max} etapas.`,
    percentRange: 'Escolha de 0 a 100%.',
  },
} as const;
