import { z } from 'zod';
import type { Clima } from '@/dominio/entidades';
import { EQUIPE_MAXIMA, SERVICOS_MAXIMO } from '@/dominio/regras/diario';
import { ehDataValida } from '@/lib/datas';

// Formulário do dia do diário (#14). O banco confere de novo clima, equipe e
// tamanho do texto; aqui ficam as mensagens da tela. A data futura é conferida
// na regra, que sabe o dia de hoje.

export const MENSAGENS_DO_DIARIO = {
  clima: 'Escolha o clima do dia.',
  servicos: 'Conte o que foi feito hoje.',
  servicosLongo: `Use até ${SERVICOS_MAXIMO} letras.`,
  equipe: `A equipe vai de 0 a ${EQUIPE_MAXIMA} pessoas.`,
  data: 'Escolha uma data válida.',
  dataFutura: 'O diário registra só até hoje.',
} as const;

export const diaSchema = z.object({
  data: z.string().trim().refine(ehDataValida, MENSAGENS_DO_DIARIO.data),
  clima: z.enum(['sol', 'nublado', 'chuva', 'chuva_forte'], { message: MENSAGENS_DO_DIARIO.clima }),
  equipe: z
    .string()
    .trim()
    .regex(/^\d{1,3}$/, MENSAGENS_DO_DIARIO.equipe)
    .transform(Number),
  servicos: z
    .string()
    .trim()
    .min(1, MENSAGENS_DO_DIARIO.servicos)
    .max(SERVICOS_MAXIMO, MENSAGENS_DO_DIARIO.servicosLongo),
});

export type CampoDoDia = keyof z.input<typeof diaSchema>;
export type ErrosDoDia = Partial<Record<CampoDoDia, string>>;

export interface DiaLido {
  data: string;
  clima: Clima;
  equipe: number;
  servicos: string;
}

/** Lê o formulário do dia. A obra e a empresa não vêm daqui. */
export function lerFormularioDoDia(
  form: FormData,
): { ok: true; dia: DiaLido } | { ok: false; erros: ErrosDoDia } {
  const texto = (campo: string) => {
    const v = form.get(campo);
    return typeof v === 'string' ? v : '';
  };
  const r = diaSchema.safeParse({
    data: texto('data'),
    clima: form.get('clima') ?? undefined,
    // Sem número, o contador começa em 0.
    equipe: texto('equipe').trim() === '' ? '0' : texto('equipe'),
    servicos: texto('servicos'),
  });
  if (!r.success) {
    const erros: ErrosDoDia = {};
    for (const issue of r.error.issues) {
      const campo = issue.path[0] as CampoDoDia | undefined;
      if (campo && !erros[campo]) erros[campo] = issue.message;
    }
    return { ok: false, erros };
  }
  return { ok: true, dia: r.data };
}

/** "Faltam 2 campos." no topo do formulário, ou a mensagem do único erro. */
export function resumoDosErros(erros: ErrosDoDia): string {
  const n = Object.keys(erros).length;
  return n > 1 ? `Faltam ${n} campos.` : (Object.values(erros)[0] ?? 'Confira os dados.');
}
