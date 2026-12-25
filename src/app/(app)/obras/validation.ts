import { z } from 'zod';
import { isValidDate } from '@/lib/dates';
import { reaisToCents } from '@/lib/money';
import { projects } from '@/i18n/pt-BR/projects';

const T = projects.form.errors;

// Campo opcional: vazio vira null.
const optional = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? null : v);

export const newProjectSchema = z.object({
  nome: z.string().trim().min(1, T.nameRequired).max(200, T.nameTooLong),
  inicio: z.string().trim().refine(isValidDate, T.invalidDate),
  endereco: z.preprocess(optional, z.string().trim().max(200, T.addressTooLong).nullable()),
  valorPrevisto: z.preprocess(
    optional,
    z
      .string()
      .transform((text, ctx) => {
        const cents = reaisToCents(text);
        if (cents === undefined) {
          ctx.addIssue({ code: 'custom', message: T.valueFormat });
          return z.NEVER;
        }
        if (cents <= 0) {
          ctx.addIssue({ code: 'custom', message: T.valuePositive });
          return z.NEVER;
        }
        return cents;
      })
      .nullable(),
  ),
});

export type ProjectField = keyof z.input<typeof newProjectSchema>;

export type FieldErrors = Partial<Record<ProjectField, string>>;

/** Reads the form. Returns data ready for the repository or one error per field. */
export function readProjectForm(form: FormData):
  | {
      ok: true;
      project: {
        name: string;
        startDate: string;
        address: string | null;
        amountExpectedCents: number | null;
      };
    }
  | { ok: false; errors: FieldErrors } {
  const r = newProjectSchema.safeParse({
    nome: form.get('nome') ?? '',
    inicio: form.get('inicio') ?? '',
    endereco: form.get('endereco') ?? '',
    valorPrevisto: form.get('valorPrevisto') ?? '',
  });
  if (!r.success) {
    const errors: FieldErrors = {};
    for (const issue of r.error.issues) {
      const field = issue.path[0] as ProjectField | undefined;
      if (field && !errors[field]) errors[field] = issue.message;
    }
    return { ok: false, errors };
  }
  const { nome, inicio, endereco, valorPrevisto } = r.data;
  return {
    ok: true,
    project: { name: nome, startDate: inicio, address: endereco, amountExpectedCents: valorPrevisto },
  };
}
