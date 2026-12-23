// Names and labels that the domain rules and `src/lib/dates.ts` hand to the
// screens, the PDFs and the reports, in pt-BR: expense categories, weather,
// the starter stage list, the crew roles, month and weekday names. Plain data,
// so domain code may import it.

export const labels = {
  category: {
    material: 'Material',
    labor: 'Mão de obra',
    designAndFees: 'Projeto e taxas',
    equipment: 'Equipamento',
    other: 'Outros',
    financingInstallment: 'Parcela do financiamento',
    ownFunds: 'Recurso próprio',
  },

  weather: {
    sun: 'Sol',
    cloudy: 'Nublado',
    rain: 'Chuva',
    heavyRain: 'Chuva forte',
  },

  noStage: 'Sem etapa',

  /** The starter stage list for a single-storey house. The weights stay in code. */
  stageModel: {
    preliminaryWork: 'Serviços preliminares',
    foundation: 'Fundação',
    structure: 'Estrutura',
    masonry: 'Alvenaria',
    roof: 'Cobertura',
    electrical: 'Instalações elétricas',
    plumbing: 'Instalações hidráulicas',
    coverings: 'Revestimentos',
    floors: 'Pisos',
    frames: 'Esquadrias',
    painting: 'Pintura',
    cleaningAndHandover: 'Limpeza e entrega',
  },

  stages: {
    readyCount: (ready: number, total: number) =>
      `${ready} de ${total} ${total === 1 ? 'etapa pronta' : 'etapas prontas'}`,
    changeToday: (up: boolean, from: number) => `${up ? 'Subiu' : 'Desceu'} de ${from}% hoje`,
  },

  crew: {
    suggestedRoles: [
      'Mestre de obras',
      'Pedreiro',
      'Servente',
      'Eletricista',
      'Encanador',
      'Carpinteiro',
      'Armador',
      'Pintor',
    ],
    nobody: 'Ninguém',
    onePerson: '1 pessoa',
    people: (count: number) => `${count} pessoas`,
  },

  period: {
    sinceStart: 'Desde o início da obra',
    since: (date: string) => `Desde ${date}`,
    range: (from: string, to: string) => `${from} a ${to}`,
  },

  dates: {
    months: [
      'Janeiro',
      'Fevereiro',
      'Março',
      'Abril',
      'Maio',
      'Junho',
      'Julho',
      'Agosto',
      'Setembro',
      'Outubro',
      'Novembro',
      'Dezembro',
    ],
    weekdaysShort: ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'],
    weekdaysLong: ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'],
    today: (ddmm: string) => `Hoje · ${ddmm}`,
    yesterday: (ddmm: string) => `Ontem · ${ddmm}`,
    weekdayAndDay: (weekday: string, ddmm: string) => `${weekday} · ${ddmm}`,
  },
} as const;
