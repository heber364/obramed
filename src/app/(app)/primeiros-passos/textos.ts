import type { Passo } from '@/dominio/regras/primeiros-passos';

// Textos aprovados pelo Héber em 18/12 (comentário do marketing na #77).

export const TEXTOS_DOS_PASSOS = {
  titulo: 'Primeiros passos',
  sub: 'Em poucos minutos sua obra está no celular.',
  fechar: 'Fechar lista',
  pronto: 'Pronto! Sua obra já está no OBRAMED. Agora é só registrar o dia a dia.',
  fechada: 'Lista fechada',
  ondeVer: 'Para ver de novo: ajustes no topo da obra › Primeiros passos.',
  feito: 'feito',
} as const;

export const PASSOS_DO_COMECO: Record<Passo, { texto: string; botao: string }> = {
  obra: { texto: 'Cadastre a sua obra. Só o nome e o endereço.', botao: 'Criar obra' },
  dia: {
    texto: 'Registre o dia: o clima, quantas pessoas trabalharam e o que foi feito.',
    botao: 'Registrar o dia',
  },
  foto: { texto: 'Tire a primeira foto da obra.', botao: 'Tirar foto' },
  link: {
    texto: 'Mande o link ao dono da obra pelo WhatsApp. Ele acompanha sem cadastro.',
    botao: 'Mandar link',
  },
};

/** Para onde cada botão leva. Sem obra ainda, tudo começa por criar a obra. */
export function rotasDosPassos(obraId: string | null): Record<Passo, string> {
  if (!obraId) {
    const criar = '/obras?nova=1';
    return { obra: criar, dia: criar, foto: criar, link: criar };
  }
  return {
    obra: '/obras?nova=1',
    dia: `/obras/${obraId}/diario/hoje`,
    foto: `/obras/${obraId}/fotos`,
    link: `/obras/${obraId}/link-do-dono`,
  };
}

export function rotuloDoProgresso(quantos: number): string {
  return `Primeiros passos, ${quantos} de 4`;
}
