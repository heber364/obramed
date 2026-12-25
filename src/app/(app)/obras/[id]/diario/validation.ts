import { z } from 'zod';
import type { Weather } from '@/domain/entities';
import { MAX_CREW_SIZE, MAX_SERVICES_LENGTH } from '@/domain/rules/diary';
import { dailyLog as T } from '@/i18n/pt-BR/daily-log';
import { isValidDate } from '@/lib/dates';

// Diary day form (#14). The database checks weather, crew and text length
// again; the screen messages live here. A future date is checked in the
// rule, which knows today's date.

export const DIARY_MESSAGES = {
  weather: T.form.errors.weather,
  services: T.form.errors.services,
  servicosLongo: T.form.errors.servicesTooLong(MAX_SERVICES_LENGTH),
  crew: T.form.errors.crew(MAX_CREW_SIZE),
  date: T.form.errors.date,
  dataFutura: T.form.errors.futureDate,
} as const;

export const daySchema = z.object({
  date: z.string().trim().refine(isValidDate, DIARY_MESSAGES.date),
  weather: z.enum(['sol', 'nublado', 'chuva', 'chuva_forte'], { message: DIARY_MESSAGES.weather }),
  crew: z
    .string()
    .trim()
    .regex(/^\d{1,3}$/, DIARY_MESSAGES.crew)
    .transform(Number),
  services: z
    .string()
    .trim()
    .min(1, DIARY_MESSAGES.services)
    .max(MAX_SERVICES_LENGTH, DIARY_MESSAGES.servicosLongo),
});

export type DayField = keyof z.input<typeof daySchema>;
export type DayErrors = Partial<Record<DayField, string>>;

export interface DayRead {
  date: string;
  weather: Weather;
  crew: number;
  services: string;
}

/** Reads the day form. The project and the company do not come from here. */
export function readDayForm(form: FormData): { ok: true; day: DayRead } | { ok: false; errors: DayErrors } {
  const text = (field: string) => {
    const v = form.get(field);
    return typeof v === 'string' ? v : '';
  };
  const r = daySchema.safeParse({
    date: text('data'),
    weather: form.get('clima') ?? undefined,
    // Without a number, the counter starts at 0.
    crew: text('equipe').trim() === '' ? '0' : text('equipe'),
    services: text('servicos'),
  });
  if (!r.success) {
    const errors: DayErrors = {};
    for (const issue of r.error.issues) {
      const field = issue.path[0] as DayField | undefined;
      if (field && !errors[field]) errors[field] = issue.message;
    }
    return { ok: false, errors };
  }
  return { ok: true, day: r.data };
}

/** "Faltam 2 campos." at the top of the form, or the message of the single error. */
export function errorsSummary(errors: DayErrors): string {
  const n = Object.keys(errors).length;
  return n > 1 ? T.form.errors.missingFields(n) : (Object.values(errors)[0] ?? T.form.errors.checkTheData);
}

// "Quem veio hoje" (#73, screen D2-dia-form): one checkbox per crew member
// (field "veio", with the id) and the "Outros sem cadastro" counter
// ("avulsos"). The rule checks that each id is in the company's crew.

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const whoCameSchema = z
  .object({
    memberIds: z.array(z.string().regex(ID, DIARY_MESSAGES.crew)),
    oneOff: z
      .string()
      .trim()
      .regex(/^\d{1,3}$/, DIARY_MESSAGES.crew)
      .transform(Number),
  })
  .refine((v) => new Set(v.memberIds).size + v.oneOff <= MAX_CREW_SIZE, DIARY_MESSAGES.crew)
  .transform((v) => ({ memberIds: [...new Set(v.memberIds)], oneOff: v.oneOff }));

export function readWhoCame(
  form: FormData,
): { ok: true; who: { memberIds: string[]; oneOff: number } } | { ok: false; error: string } {
  const oneOff = form.get('avulsos');
  const r = whoCameSchema.safeParse({
    memberIds: form.getAll('veio').map((v) => (typeof v === 'string' ? v : '')),
    // Without a number, the counter starts at 0.
    oneOff: typeof oneOff === 'string' && oneOff.trim() !== '' ? oneOff : '0',
  });
  return r.success
    ? { ok: true, who: r.data }
    : { ok: false, error: r.error.issues[0]?.message ?? DIARY_MESSAGES.crew };
}

/** Cap on ids accepted from the form: the day shows up to 10, the gallery may have put more. */
const MAX_PHOTOS_IN_FORM = 100;
const dayPhotosSchema = z.array(z.uuid()).max(MAX_PHOTOS_IN_FORM);

/**
 * The photos shown in "Fotos do dia" (#72), to go with the saved day. An id
 * that is not a uuid or a list that is too big: no photo changes day (the photos
 * stay on the day they were uploaded, nothing is lost).
 */
export function readDayPhotos(form: FormData): string[] {
  const r = dayPhotosSchema.safeParse(form.getAll('foto').map((v) => (typeof v === 'string' ? v : '')));
  return r.success ? [...new Set(r.data)] : [];
}
