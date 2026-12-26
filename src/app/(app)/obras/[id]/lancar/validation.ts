import { z } from 'zod';
import type { Category, EntryType } from '@/domain/entities';
import { isCategoryOfType, MAX_AMOUNT_CENTS } from '@/domain/rules/entries';
import { money } from '@/i18n/pt-BR/money';
import { isValidDate, todayInSaoPaulo } from '@/lib/dates';

const T = money.validation;

// The keypad sends the amount already in cents, digits only. The date comes from the
// Data button; without a date, today in the São Paulo time zone.
//
// Stage (issue 105): without the field in the form, the stage stays as it is (undefined);
// empty is "Sem etapa" (null); otherwise, the stage id. Whether the stage can be
// saved (Pro plan, active stage of the project) is decided by the server rule.

const emptyBecomes = (defaultValue: () => unknown) => (v: unknown) =>
  v === null || v === undefined || (typeof v === 'string' && v.trim() === '') ? defaultValue() : v;

export const entrySchema = z
  .object({
    tipo: z.enum(['despesa', 'receita'], { message: T.chooseKind }),
    categoria: z.string(),
    valorCentavos: z
      .string()
      .regex(/^\d{1,10}$/, T.typeAmount)
      .transform(Number)
      .refine((v) => v > 0, T.typeAmount)
      .refine((v) => v <= MAX_AMOUNT_CENTS, T.amountMax),
    data: z.preprocess(
      emptyBecomes(() => todayInSaoPaulo()),
      z.string().trim().refine(isValidDate, T.chooseDate),
    ),
    descricao: z.preprocess(
      emptyBecomes(() => null),
      z.string().trim().max(120, T.descriptionMax).nullable(),
    ),
    etapaId: z
      .union([z.literal(''), z.uuid({ message: T.chooseStage })], {
        message: T.chooseStage,
      })
      .nullish()
      .transform((v) => (v === null || v === undefined ? undefined : v === '' ? null : v)),
  })
  .superRefine((v, ctx) => {
    if (!isCategoryOfType(v.tipo, v.categoria)) {
      ctx.addIssue({ code: 'custom', path: ['categoria'], message: T.chooseCategory });
    }
    if (v.tipo === 'receita' && typeof v.etapaId === 'string') {
      ctx.addIssue({ code: 'custom', path: ['etapaId'], message: T.incomeHasNoStage });
    }
  });

export type EntryField = keyof z.input<typeof entrySchema>;
export type EntryErrors = Partial<Record<EntryField, string>>;

export interface EntryRead {
  type: EntryType;
  category: Category;
  amountCents: number;
  date: string;
  description: string | null;
  /** undefined: the form did not send the field, the stage stays as it is. */
  stageId?: string | null;
}

/** Reads the entry form. The project and the company do not come from here. */
export function readEntryForm(
  form: FormData,
): { ok: true; entry: EntryRead } | { ok: false; errors: EntryErrors } {
  const r = entrySchema.safeParse({
    tipo: form.get('tipo'),
    categoria: form.get('categoria') ?? '',
    valorCentavos: form.get('valorCentavos') ?? '',
    data: form.get('data'),
    descricao: form.get('descricao'),
    etapaId: form.get('etapaId'),
  });
  if (!r.success) {
    const errors: EntryErrors = {};
    for (const issue of r.error.issues) {
      const field = issue.path[0] as EntryField | undefined;
      if (field && !errors[field]) errors[field] = issue.message;
    }
    return { ok: false, errors };
  }
  const { tipo, categoria, valorCentavos, data, descricao, etapaId } = r.data;
  //   // superRefine already guaranteed that the category belongs to the type.
  return {
    ok: true,
    entry: {
      type: tipo,
      category: categoria as Category,
      amountCents: valorCentavos,
      date: data,
      description: descricao,
      ...(etapaId !== undefined && { stageId: etapaId }),
    },
  };
}
