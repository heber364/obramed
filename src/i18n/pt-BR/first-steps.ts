import type { Passo } from '@/domain/rules/first-steps';

// "Primeiros passos" card (#77). Copy approved by Héber on 18/12 (marketing
// comment on #77).

export const firstSteps = {
  title: 'Primeiros passos',
  subtitle: 'Em poucos minutos sua obra está no celular.',
  close: 'Fechar lista',
  allDone: 'Pronto! Sua obra já está no OBRAMED. Agora é só registrar o dia a dia.',
  dismissed: 'Lista fechada',
  whereToReopen: 'Para ver de novo: ajustes no topo da obra › Primeiros passos.',
  /** Screen-reader-only mark next to a step that is done. */
  stepDone: 'feito',
  progress: (done: number, total: number) => `Primeiros passos, ${done} de ${total}`,
  steps: {
    obra: { text: 'Cadastre a sua obra. Só o nome e o endereço.', button: 'Criar obra' },
    dia: {
      text: 'Registre o dia: o clima, quantas pessoas trabalharam e o que foi feito.',
      button: 'Registrar o dia',
    },
    foto: { text: 'Tire a primeira foto da obra.', button: 'Tirar foto' },
    link: {
      text: 'Mande o link ao dono da obra pelo WhatsApp. Ele acompanha sem cadastro.',
      button: 'Mandar link',
    },
  } satisfies Record<Passo, { text: string; button: string }>,
} as const;
