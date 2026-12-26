// Public landing page (issue 78), in pt-BR. The text comes from the Marketing
// draft and the Designer boards, with the decisions of the Architect plan:
// no "Construtora" card, a trial that starts with no card and no Pix, a
// security answer with only true facts, and a footer with no contact, tax id
// or terms until the company gives them.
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
  /** "159,80", the yearly saving, without "R$". */
  saving: string;
}

export function landing(f: LandingFigures) {
  return {
    seo: {
      title: 'OBRAMED: app de gestão de obras no celular | Comece grátis',
      description: `Controle gastos, diário de obra com fotos e o % da obra no celular. Mande o andamento ao dono pelo WhatsApp. Grátis até ${f.freeProjects} obras ou Pro por R$ ${f.monthly}/mês.`,
    },
    brand: { name: 'OBRAMED', initials: 'OB', home: 'OBRAMED, início' },
    signIn: 'Entrar',
    startFree: 'Começar grátis',
    startTrial: `Testar o Pro por ${f.trialDays} dias`,
    createAccount: 'Criar conta',
    hero: {
      title: 'Sua obra na palma da mão,',
      titleEmphasis: 'sem planilha',
      text: 'Lance gastos, registre o dia a dia com fotos e mande ao dono um link pelo WhatsApp com o andamento da obra. Tudo no celular, em poucos toques.',
      note: `Grátis para até ${f.freeProjects} obras, sem cartão. Quer mais? Teste o Pro por ${f.trialDays} dias.`,
      phone: {
        label: 'Celular com a tela inicial do OBRAMED: avanço da obra em 12% e total gasto de R$ 8.240,00',
        // Made-up example data, not from any customer.
        project: 'Casa Rua das Acácias',
        day: 'Dia 6 · começou em 16/12/2026',
        progress: 'Avanço da obra',
        progressValue: '12%',
        spent: 'Total gasto',
        currency: 'R$',
        spentValue: '8.240,00',
        today: 'Hoje no diário',
        todayValue: 'Laje do 1º andar · 4 fotos',
        tabs: ['Início', 'Financeiro', 'Lançar', 'Diário', 'Avanço'],
      },
    },
    pain: {
      title: 'Obra sem controle custa caro',
      items: [
        'Nota de material numa gaveta, pagamento de pedreiro no papel e a planilha sempre atrasada.',
        'No fim do mês, ninguém sabe direito quanto já saiu e quanto ainda falta.',
        'O dono liga toda semana perguntando como está a obra.',
        'Quando a parcela da Caixa cai, é difícil mostrar para onde foi o dinheiro.',
      ],
      closing: 'O OBRAMED junta tudo isso num app só, feito para usar no canteiro, com o celular na mão.',
    },
    steps: {
      eyebrow: 'Como funciona o app de gestão de obras',
      title: 'Em três passos',
      items: [
        { title: 'Cadastre a sua obra.', text: 'Nome, endereço e pronto.' },
        {
          title: 'Lance no dia a dia.',
          text: 'Cada gasto ou receita em poucos toques, escolhendo a categoria num botão. No fim do dia, registre o diário com fotos.',
        },
        {
          title: 'Acompanhe e compartilhe.',
          text: 'Veja o % da obra e quanto já foi gasto, gere o relatório em PDF e mande o link do diário ao dono pelo WhatsApp.',
        },
      ],
    },
    features: {
      eyebrow: 'Controle de gastos, diário de obra e % da obra num só lugar',
      title: 'O que você faz com o OBRAMED',
      items: [
        {
          title: 'Receitas e despesas',
          text: 'Lance gastos e entradas com categorias em botões, inclusive a parcela da Caixa recebida.',
        },
        {
          title: 'Relatório em PDF',
          text: 'Um resumo do que entrou e saiu, pronto para mandar ou imprimir.',
        },
        { title: 'Diário de obra', text: 'Fotos, equipe, clima e serviço feito em cada dia.' },
        {
          title: 'Link para o dono',
          text: 'Um link só de leitura, enviado pelo WhatsApp, em que o dono vê o % da obra, o total gasto e o diário com fotos, sem cadastro e sem baixar nada.',
        },
        {
          title: 'Avanço da obra em %',
          text: 'Marque o andamento de cada etapa e veja o % da obra e quanto já foi gasto, sem número demais na tela.',
        },
        {
          title: 'Feito para o celular',
          text: 'Poucos toques, pouca digitação e uma tela inicial com só o que importa.',
        },
      ],
      proTitle: 'No Pro',
      proBadge: 'PRO',
      proItems: [
        'Obras sem limite',
        `Mais de ${f.freePhotos} fotos por obra`,
        'Diário em PDF (em breve)',
        'Etapas do seu jeito',
      ],
    },
    audience: {
      eyebrow: 'Para dono de obra e para construtora pequena',
      title: 'Feito para quem constrói e para quem toca a obra',
      items: [
        {
          title: 'Dono de obra',
          text: 'Você está construindo a sua casa e quer saber, sem planilha, quanto já gastou, quanto entrou da Caixa e em que pé a obra está. O OBRAMED mostra isso no seu celular, com fotos do que foi feito em cada dia.',
        },
        {
          title: 'Engenheiro e construtora pequena',
          text: `Você acompanha obras de clientes e perde tempo respondendo "como está a obra?". Com o OBRAMED, você registra o diário no canteiro e manda um link pelo WhatsApp. O cliente acompanha sozinho e confia mais no seu trabalho. Com até ${f.freeProjects} obras você usa de graça; com mais, o Pro não tem limite de obras.`,
        },
      ],
    },
    plans: {
      eyebrow: 'Planos e preços',
      title: 'Um preço justo para quem está construindo',
      free: {
        name: 'Grátis',
        price: 'R$ 0',
        priceNote: 'sem cartão',
        who: `Quem constrói a própria casa ou toca até ${f.freeProjects} obras`,
        items: [
          `Até ${f.freeProjects} obras ativas`,
          'Receitas e despesas',
          'Relatório financeiro em PDF',
          `Diário com até ${f.freePhotos} fotos por obra`,
          'Link para o dono',
          '% da obra',
        ],
      },
      pro: {
        name: 'Pro',
        price: `R$ ${f.monthly}`,
        perMonth: '/mês',
        priceNote: `ou R$ ${f.yearly}/ano`,
        who: 'Engenheiro, empreiteiro e quem precisa de mais',
        items: [
          'Tudo do grátis',
          'Obras sem limite',
          `Mais de ${f.freePhotos} fotos por obra`,
          'Diário em PDF (em breve)',
        ],
        trialTag: `Teste de ${f.trialDays} dias`,
      },
      note: `No Pro você não paga a mais por obra extra. No plano anual você paga R$ ${f.yearly} e economiza R$ ${f.saving}, o mesmo que dois meses. Pagamento por Pix ou cartão, pelo Asaas. Cancele quando quiser.`,
      payments: ['Pix', 'Cartão'],
    },
    trial: {
      title: `Teste o Pro por ${f.trialDays} dias`,
      badge: 'PRO',
      text: `Use todas as funções do Pro por ${f.trialDays} dias. O teste começa sem cartão e sem Pix. No fim dos ${f.trialDays} dias, você escolhe cartão ou Pix e paga na página segura do Asaas. Se não assinar, você continua no grátis e nada é apagado.`,
    },
    faq: {
      title: 'Perguntas frequentes',
      items: [
        {
          question: 'Preciso instalar alguma coisa?',
          answer:
            'Não precisa baixar de loja. O OBRAMED abre no navegador do celular e você pode colocá-lo na tela inicial, como um app.',
        },
        {
          question: 'O dono da obra precisa pagar ou se cadastrar para ver o diário?',
          answer:
            'Não. Ele recebe um link pelo WhatsApp e vê o % da obra, o total gasto e o diário com fotos, sem cadastro. Você escolhe por quanto tempo o link vale.',
        },
        {
          question: 'Serve para obra financiada pela Caixa?',
          answer:
            'Sim. Você lança cada parcela recebida da Caixa como receita e acompanha os gastos no relatório.',
        },
        {
          question: 'Posso cancelar quando quiser?',
          answer:
            'Sim. Você continua no Pro até o fim do período pago e depois volta para o grátis, sem perder seus dados.',
        },
        {
          question: 'Meus dados ficam seguros?',
          answer:
            'Os dados de cada empresa ficam separados: o próprio banco de dados impede que uma empresa veja os dados de outra. A senha é guardada com proteção forte, nunca em texto. A conexão é sempre criptografada e as fotos ficam num armazenamento privado, que só abre para quem tem acesso à obra ou para o link do dono. O pagamento é feito na página do Asaas: o OBRAMED não vê nem guarda os dados do seu cartão.',
        },
        {
          question: 'Tenho mais de uma obra. Posso usar?',
          answer: `Sim. O grátis aceita até ${f.freeProjects} obras ativas ao mesmo tempo, e o Pro não tem limite de obras.`,
        },
        {
          question: 'O que acontece se eu não assinar depois do teste?',
          answer: `Você volta para o grátis e nada é apagado. As obras além da ${f.freeProjects}ª ficam só para consulta até você assinar ou arquivar alguma.`,
        },
      ],
    },
    finalCall: {
      title: 'Comece hoje a ter a sua obra sob controle',
      text: 'Cadastre sua obra em poucos minutos e veja tudo no celular.',
    },
    footer: { copyright: '© 2026 OBRAMED' },
  };
}

/** Example figures. The page never uses this: it exists so that the catalog test reads every text. */
export const landingExample = landing({
  freeProjects: 3,
  freePhotos: 30,
  trialDays: 14,
  monthly: '79,90',
  yearly: '799',
  saving: '159,80',
});
