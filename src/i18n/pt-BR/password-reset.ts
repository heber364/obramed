// Text of the "forgot my password" screens (issue 212). The messages of `server` are
// what src/auth/password-reset-actions.ts returns; the screens show them as they come.
// None of them says whether an email has an account.

export const passwordReset = {
  request: {
    title: 'Esqueci minha senha',
    intro: 'Digite o e-mail da sua conta. Enviaremos um código de 6 números.',
    submit: 'Enviar código',
    submitting: 'Enviando…',
    backToSignIn: 'Voltar para entrar',
  },
  code: {
    title: 'Crie uma nova senha',
    intro: 'Se este e-mail tiver conta, enviamos um código.',
    codeLabel: 'Código',
    codeHelp: 'Digite os 6 números.',
    passwordLabel: 'Nova senha',
    passwordHelp: 'Mínimo de 10 caracteres.',
    confirmLabel: 'Repita a nova senha',
    submit: 'Salvar nova senha',
    submitting: 'Salvando…',
    askAnother: 'Pedir outro código',
  },
  server: {
    invalidEmail: 'Confira o e-mail. Ele precisa de @ e do final, como nome@email.com.',
    // Same text for a wrong code, an expired one and an unknown email.
    badCode: 'Código incorreto ou vencido. Confira ou peça outro código.',
    invalidCode: 'Digite os 6 números do código.',
    mismatch: 'As duas senhas precisam ser iguais.',
    tooMany: 'Muitas tentativas. Tente de novo mais tarde.',
  },
} as const;
