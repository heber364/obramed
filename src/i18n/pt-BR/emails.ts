// Fixed text shared by every email (issue 210). The text of each email (confirmation,
// password reset, trial reminders) goes in its own issue, next to this one.

export const emails = {
  confirmation: {
    subject: 'Seu código de confirmação do OBRAMED',
    title: 'Confirme seu e-mail',
    intro: 'Use este código para confirmar seu e-mail no OBRAMED:',
    validFor: (minutes: number) => `O código vale por ${minutes} minutos e só pode ser usado uma vez.`,
  },

  signature: 'Equipe OBRAMED',
  ignoreNote: 'Se você não pediu isto, pode ignorar este e-mail.',
};
