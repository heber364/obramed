// Text of the "confirm your email" screen (issue 211). The messages of `server` are
// what src/auth/email-actions.ts returns; the screen shows them as they come.

export const emailConfirmation = {
  title: 'Confirme seu e-mail',
  intro: 'Enviamos um código de 6 números para seu e-mail.',
  codeLabel: 'Código',
  codeHelp: 'Digite os 6 números.',
  submit: 'Confirmar',
  submitting: 'Confirmando…',
  resend: 'Enviar outro código',
  resending: 'Enviando…',
  resendIn: (seconds: number) => `Enviar outro código em ${seconds} s`,
  resent: 'Enviamos outro código para seu e-mail.',
  signOut: 'Sair',
  server: {
    invalidCode: 'Digite os 6 números do código.',
    wrongCode: 'Código incorreto. Confira e tente de novo.',
    expiredCode: 'Esse código venceu ou não existe. Peça outro código.',
    deadCode: 'Muitas tentativas com esse código. Peça outro código.',
    wait: 'Espere um pouco para pedir outro código.',
    tooMany: 'Você pediu muitos códigos. Tente de novo mais tarde.',
    unavailable: 'Não conseguimos enviar o e-mail agora. Tente de novo em instantes.',
  },
} as const;
