import { z } from 'zod';
import type { NewCrewMember } from '@/domain/entities';
import { JOB_TITLE_MAX, SUGGESTED_JOB_TITLES, NAME_MAX } from '@/domain/rules/crew';
import { team as T } from '@/i18n/pt-BR/team';

// "New person" crew form (issue 73, screens D2-pessoa and D2-pessoa-erro).
// The database checks the length again; the screen messages live here. The role
// comes from a chip; "other" uses the "Which role?" field.

export const ROLE_OTHER = 'outra';

export const PERSON_MESSAGES = {
  nome: T.validation.name,
  nomeLongo: T.validation.nameTooLong(NAME_MAX),
  funcao: T.validation.role,
  funcaoOutra: T.validation.otherRole,
  funcaoLonga: T.validation.roleTooLong(JOB_TITLE_MAX),
  /** The notice at the top of the sheet when only the name is missing. */
  faltaNome: T.validation.missingName,
} as const;

const suggested: readonly string[] = SUGGESTED_JOB_TITLES;

export const personSchema = z
  .object({
    nome: z.string().trim().min(1, PERSON_MESSAGES.nome).max(NAME_MAX, PERSON_MESSAGES.nomeLongo),
    funcao: z.string().refine((f) => f === ROLE_OTHER || suggested.includes(f), PERSON_MESSAGES.funcao),
    funcaoOutra: z.string().trim().max(JOB_TITLE_MAX, PERSON_MESSAGES.funcaoLonga),
  })
  .superRefine((v, ctx) => {
    if (v.funcao === ROLE_OTHER && v.funcaoOutra === '')
      ctx.addIssue({ code: 'custom', path: ['funcaoOutra'], message: PERSON_MESSAGES.funcaoOutra });
  })
  .transform((v): NewCrewMember => ({
    name: v.nome,
    jobTitle: v.funcao === ROLE_OTHER ? v.funcaoOutra : v.funcao,
  }));

export type PersonField = 'nome' | 'funcao' | 'funcaoOutra';
export type PersonErrors = Partial<Record<PersonField, string>>;

/** Reads the person form. The company does not come from here. */
export function readPersonForm(
  form: FormData,
): { ok: true; person: NewCrewMember } | { ok: false; errors: PersonErrors } {
  const text = (field: string) => {
    const v = form.get(field);
    return typeof v === 'string' ? v : '';
  };
  const r = personSchema.safeParse({
    nome: text('nome'),
    funcao: text('funcao'),
    funcaoOutra: text('funcao_outra'),
  });
  if (r.success) return { ok: true, person: r.data };
  const errors: PersonErrors = {};
  for (const issue of r.error.issues) {
    const field = issue.path[0] as PersonField | undefined;
    if (field && !errors[field]) errors[field] = issue.message;
  }
  return { ok: false, errors: errors };
}

/** For the screen to open "Edit": the saved role becomes a chip, or "other" with the text. */
export function roleOnScreen(role: string): { role: string; otherRole: string } {
  return suggested.includes(role) ? { role: role, otherRole: '' } : { role: ROLE_OTHER, otherRole: role };
}
