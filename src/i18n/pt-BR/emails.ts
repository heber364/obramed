// Fixed text shared by every email (issue 210). The text of each email (confirmation,
// password reset, trial reminders) goes in its own issue, next to this one.

export const emails = {
  confirmation: {
    subject: 'Seu código de confirmação do OBRAMED',
    title: 'Confirme seu e-mail',
    intro: 'Use este código para confirmar seu e-mail no OBRAMED:',
    validFor: (minutes: number) => `O código vale por ${minutes} minutos e só pode ser usado uma vez.`,
  },

  passwordReset: {
    subject: 'Seu código para criar uma nova senha no OBRAMED',
    title: 'Crie uma nova senha',
    intro: 'Use este código para criar uma nova senha no OBRAMED:',
    validFor: (minutes: number) => `O código vale por ${minutes} minutos e só pode ser usado uma vez.`,
  },

  passwordChanged: {
    subject: 'Sua senha do OBRAMED foi alterada',
    title: 'Senha alterada',
    intro: 'A senha da sua conta no OBRAMED acabou de ser alterada.',
    warning: 'Se não foi você, peça um novo código em "Esqueci minha senha" e crie outra senha.',
  },

  signature: 'Equipe OBRAMED',
  ignoreNote: 'Se você não pediu isto, pode ignorar este e-mail.',
};
