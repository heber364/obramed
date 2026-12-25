import { z } from 'zod';
import type { Weather } from '@/domain/entities';
import { MAX_CREW_SIZE, MAX_SERVICES_LENGTH } from '@/domain/rules/diary';
import { dailyLog as T } from '@/i18n/pt-BR/daily-log';
import { isValidDate } from '@/lib/dates';

// Formulário do dia do diário (#14). O banco confere de novo clima, equipe e
// tamanho do texto; aqui ficam as mensagens da tela. A data futura é conferida
// na regra, que sabe o dia de hoje.

export const MENSAGENS_DO_DIARIO = {
  clima: T.form.errors.weather,
  servicos: T.form.errors.services,
  servicosLongo: T.form.errors.servicesTooLong(MAX_SERVICES_LENGTH),
  equipe: T.form.errors.crew(MAX_CREW_SIZE),
  data: T.form.errors.date,
  dataFutura: T.form.errors.futureDate,
} as const;

export const diaSchema = z.object({
  data: z.string().trim().refine(isValidDate, MENSAGENS_DO_DIARIO.data),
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
    .max(MAX_SERVICES_LENGTH, MENSAGENS_DO_DIARIO.servicosLongo),
});

export type CampoDoDia = keyof z.input<typeof diaSchema>;
export type ErrosDoDia = Partial<Record<CampoDoDia, string>>;

export interface DiaLido {
  data: string;
  clima: Weather;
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
  return n > 1 ? T.form.errors.missingFields(n) : (Object.values(erros)[0] ?? T.form.errors.checkTheData);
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
  .refine((v) => new Set(v.pessoaIds).size + v.avulsos <= MAX_CREW_SIZE, MENSAGENS_DO_DIARIO.equipe)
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
