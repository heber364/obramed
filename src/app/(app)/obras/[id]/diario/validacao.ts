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

// "Quem veio hoje" (#73, tela D2-dia-form): uma caixa marcada por pessoa da
// equipe (campo "veio", com o id) e o contador "Outros sem cadastro"
// ("avulsos"). A regra confere se cada id é da equipe da empresa.

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const quemVeioSchema = z
  .object({
    pessoaIds: z.array(z.string().regex(ID, MENSAGENS_DO_DIARIO.equipe)),
    avulsos: z
      .string()
      .trim()
      .regex(/^\d{1,3}$/, MENSAGENS_DO_DIARIO.equipe)
      .transform(Number),
  })
  .refine((v) => new Set(v.pessoaIds).size + v.avulsos <= EQUIPE_MAXIMA, MENSAGENS_DO_DIARIO.equipe)
  .transform((v) => ({ pessoaIds: [...new Set(v.pessoaIds)], avulsos: v.avulsos }));

export function lerQuemVeio(
  form: FormData,
): { ok: true; quem: { pessoaIds: string[]; avulsos: number } } | { ok: false; erro: string } {
  const avulsos = form.get('avulsos');
  const r = quemVeioSchema.safeParse({
    pessoaIds: form.getAll('veio').map((v) => (typeof v === 'string' ? v : '')),
    // Sem número, o contador começa em 0.
    avulsos: typeof avulsos === 'string' && avulsos.trim() !== '' ? avulsos : '0',
  });
  return r.success
    ? { ok: true, quem: r.data }
    : { ok: false, erro: r.error.issues[0]?.message ?? MENSAGENS_DO_DIARIO.equipe };
}

/** Teto de ids aceitos do formulário: o dia mostra até 10, a galeria pode ter posto mais. */
const FOTOS_MAXIMAS_NO_FORMULARIO = 100;
const fotosDoDiaSchema = z.array(z.uuid()).max(FOTOS_MAXIMAS_NO_FORMULARIO);

/**
 * As fotos mostradas no "Fotos do dia" (#72), para irem com o dia salvo. Um id
 * que não é uuid ou uma lista grande demais: nenhuma foto muda de dia (as fotos
 * continuam no dia em que foram enviadas, sem perder nada).
 */
export function lerFotosDoDia(form: FormData): string[] {
  const r = fotosDoDiaSchema.safeParse(form.getAll('foto').map((v) => (typeof v === 'string' ? v : '')));
  return r.success ? [...new Set(r.data)] : [];
}
