// Public landing page (issues 78, 260 and 261), in pt-BR. The text comes from the
// "Landing V1 Fita" board of the Designer; every text is an example until the
// Marketing writes the final one. Decisions of the Architect plan: no
// "Construtora" card, a trial that starts with no card and no Pix, a security
// answer with only true facts, and a footer with no contact, tax id or terms
// until the company gives the pages.
//
// Every number is an argument (prices, limits, trial days), so the page
// follows the domain constants: see `src/app/landing/landing-figures.ts`.

export interface LandingFigures {
  /** Active projects on the free plan. */
  freeProjects: number;
  /** Photos per project on the free plan. */
  freePhotos: number;
  /** Trial days of the Pro plan. */
  trialDays: number;
  /** "79,90", without "R$". */
  monthly: string;
  /** "799", without "R$" and with no cents when it is a whole number. */
  yearly: string;
}

export function landing(f: LandingFigures) {
  return {
    seo: {
      title: 'OBRAMED: app de gestão de obras no celular | Comece grátis',
      description: `Controle gastos, diário de obra com fotos e o % da obra no celular. Mande o andamento ao dono pelo WhatsApp. Grátis até ${f.freeProjects} obras ou Pro por R$ ${f.monthly}/mês.`,
    },
    brand: { name: 'OBRAMED', home: 'OBRAMED, início' },
    nav: { label: 'Principal', how: 'Como funciona', plans: 'Planos' },
    signIn: 'Entrar',
    startFree: 'Começar grátis',
    startTrial: 'Testar o Pro',
    createAccount: 'Criar conta',
    freeNote: `Grátis até ${f.freeProjects} obras. Sem cartão.`,
    hero: {
      tag: 'Gestão de obra no celular',
      // Two lines of one title. Kept in normal case: the CSS shows it in capitals,
      // because screen readers sometimes spell out words written in capitals.
      title: 'Sua obra',
      titleAccent: 'no bolso.',
      text: 'Do primeiro gasto à entrega: lance na hora, veja o avanço de cada etapa e mostre ao cliente onde foi cada real.',
      // The numbers in the screen images are example data (the project "Casa do Jardim").
      alt: 'Tela Início do OBRAMED com a obra de exemplo Casa do Jardim: 38% pronta, R$ 86.450 gastos e saldo de R$ 13.550.',
    },
    screens: {
      title: 'Três telas, a obra inteira.',
      hint: 'arraste →',
      region: 'Telas do app',
      items: [
        {
          title: 'Lançar',
          text: 'Gasto ou entrada em 3 toques, no canteiro.',
          alt: 'Tela Lançar do OBRAMED: despesa de material de R$ 320,00 na etapa Estrutura, com teclado de números e o botão Salvar despesa.',
        },
        {
          title: 'Avanço',
          text: 'Quanto falta em cada etapa, num número só.',
          alt: 'Tela Avanço do OBRAMED: obra 38% pronta, com Serviços preliminares e Fundação prontas, Estrutura em 70%, Alvenaria em 40% e Cobertura em 0%.',
        },
        {
          title: 'Diário',
          text: 'A foto prova o serviço, dia a dia.',
          alt: 'Tela Diário do OBRAMED: três dias de registro da obra, cada um com o clima, a equipe e o serviço feito, e o botão Registrar hoje.',
        },
      ],
    },
    site: {
      tag: 'Feita para o canteiro',
      items: [
        { title: 'Lê no sol', text: 'Letra grande e cores fortes.' },
        { title: 'Botões grandes', text: 'Dá para usar com luva ou mão suja.' },
        { title: 'Sem baixar na loja', text: 'Abre no navegador e fica na tela do celular.' },
      ],
    },
    plans: {
      title: 'Planos',
      free: {
        name: 'Grátis',
        price: 'R$ 0',
        items: [
          `Até ${f.freeProjects} obras ativas`,
          'Lançar gastos e entradas',
          'Avanço por etapa',
          `Até ${f.freePhotos} fotos por obra`,
        ],
      },
      pro: {
        name: 'Pro',
        badge: 'PRO',
        price: `R$ ${f.monthly}`,
        priceNote: `/mês ou R$ ${f.yearly}/ano`,
        trial: `${f.trialDays} dias grátis, sem cartão`,
        items: [
          'Obras ilimitadas',
          `Fotos sem o limite de ${f.freePhotos} por obra`,
          'Gasto ligado à etapa',
          'Criar etapas e mudar pesos',
        ],
        afterTrial: 'Depois do teste, pague no cartão (mensal ou anual) ou no Pix.',
      },
    },
    faq: {
      title: 'Perguntas',
      items: [
        {
          question: 'Preciso de cartão para testar?',
          answer: `Não. Você testa o Pro por ${f.trialDays} dias sem cartão e sem Pix.`,
        },
        {
          question: 'E se eu não continuar no Pro?',
          answer: 'Sua conta volta para o grátis. Nada é apagado.',
        },
        {
          question: 'Funciona com internet fraca?',
          answer:
            'Precisa de internet para salvar, mas foi feita para sinal fraco: as telas são leves e, se uma foto não subir, ela fica na tela com o botão para tentar de novo.',
        },
        {
          question: 'Meus dados ficam seguros?',
          answer:
            'Os dados de cada empresa ficam separados: o próprio banco de dados impede que uma empresa veja os dados de outra. A senha é guardada com proteção forte, nunca em texto. A conexão é sempre criptografada e as fotos ficam num armazenamento privado, que só abre para quem tem acesso à obra ou para o link do dono. O pagamento é feito na página do Asaas: o OBRAMED não vê nem guarda os dados do seu cartão.',
        },
      ],
    },
    finalCall: { title: 'Comece sua primeira obra hoje.' },
    footer: { copyright: '© 2026 OBRAMED' },
  };
}

/** Example figures. The page never uses this: it exists so that tests can read every text. */
export const landingExample = landing({
  freeProjects: 3,
  freePhotos: 30,
  trialDays: 14,
  monthly: '79,90',
  yearly: '799',
});
