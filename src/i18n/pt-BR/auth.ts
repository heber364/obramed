// Screen text of the sign-in and sign-up screens, in pt-BR. Only text lives
// here: the session, password and validation logic stay where they are.
//
// `wrongLogin` and `blocked` are the exact messages `src/auth/actions.ts`
// returns. The screen reads them to pick the alert, so the two sides must stay
// the same (a unit test checks it). They never say whether an e-mail exists.

export const auth = {
  brand: {
    name: 'OBRAMED',
    tagline: 'Sua obra no celular.',
    description: 'Gastos, diário com fotos e avanço da obra, num lugar só.',
  },

  signIn: {
    title: 'Entrar',
    submit: 'Entrar',
    submitting: 'Entrando…',
    noAccount: 'Ainda não tem conta?',
    createAccount: 'Criar conta',
    forgotPassword: 'Esqueci minha senha',
  },

  signUp: {
    title: 'Criar conta',
    submit: 'Criar conta',
    submitting: 'Criando conta…',
    haveAccount: 'Já tem conta?',
    signIn: 'Entrar',
    nameLabel: 'Seu nome',
    companyLabel: 'Empresa ou obra',
    companyPlaceholder: 'Ex.: Construtora Silva',
    passwordHelp: 'Mínimo de 10 caracteres.',
  },

  fields: {
    emailLabel: 'E-mail',
    emailPlaceholder: 'nome@email.com',
    passwordLabel: 'Senha',
    showPassword: 'Mostrar senha',
    show: 'Mostrar',
    hide: 'Ocultar',
  },

  errors: {
    invalidEmail: 'Confira o e-mail. Ele precisa de @ e do final, como nome@email.com.',
    passwordEmpty: 'Digite sua senha.',
    nameEmpty: 'Informe seu nome.',
    companyEmpty: 'Informe o nome da empresa ou da obra.',
    passwordShort: 'A senha precisa ter pelo menos 10 caracteres.',
  },

  /** Messages returned by `src/auth/actions.ts`, and the alerts they open. */
  server: {
    wrongLogin: 'E-mail ou senha incorretos.',
    wrongLoginDetail: 'Confira as letras maiúsculas e tente de novo.',
    blocked: 'Muitas tentativas. Espere 15 minutos e tente de novo.',
    blockedTitle: 'Muitas tentativas.',
    blockedDetail: 'Espere 15 minutos e tente de novo.',
    invalidData: 'Dados inválidos.',
    emailInUse: 'Não foi possível criar a conta com esse e-mail.',
  },

  /** Messages of the zod schemas in `src/auth/validation.ts`. */
  validation: {
    invalidEmail: 'E-mail inválido',
    passwordShort: 'A senha precisa ter pelo menos 10 caracteres',
    passwordLong: 'A senha pode ter até 128 caracteres',
    nameRequired: 'Informe seu nome',
    companyRequired: 'Informe o nome da empresa ou da obra',
  },
} as const;
