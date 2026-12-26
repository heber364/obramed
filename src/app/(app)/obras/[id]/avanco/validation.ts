import { z } from 'zod';
import type { StageInList } from '@/domain/entities';
import { MAX_STAGES, NAME_MAX } from '@/domain/rules/stages';
import { progress as T } from '@/i18n/pt-BR/progress';

// Physical progress forms (issue #16). The project and the company do not come from here:
// the company comes from the session, and the repository only accepts its project and stage.

const percent = (message: string) =>
  z
    .string()
    .trim()
    .regex(/^\d{1,3}$/, message)
    .transform(Number)
    .refine((v) => v <= 100, message);

const stageSchema = z.object({
  id: z.preprocess((v) => (v === '' || v === null ? undefined : v), z.uuid().optional()),
  name: z.string().trim().min(1, T.errors.nameRequired).max(NAME_MAX, T.errors.nameTooLong(NAME_MAX)),
  weight: percent(T.errors.weightRange),
});

export type StageField = 'nome' | 'peso';

export interface StageError {
  /** Position of the row in the list, from 0. */
  row: number;
  field: StageField | 'lista';
  message: string;
}

/**
 * Reads the list of stages. Each row sends `id` (empty for a new stage), `nome`
 * and `peso`, in screen order; the saved order is the order of the fields.
 */
export function readStagesForm(
  form: FormData,
): { ok: true; list: StageInList[] } | { ok: false; errors: StageError[] } {
  const ids = form.getAll('id');
  const names = form.getAll('nome');
  const weights = form.getAll('peso');
  if (ids.length !== names.length || names.length !== weights.length) {
    return { ok: false, errors: [{ row: 0, field: 'lista', message: T.errors.checkStages }] };
  }
  if (names.length > MAX_STAGES) {
    return {
      ok: false,
      errors: [{ row: 0, field: 'lista', message: T.errors.tooManyStages(MAX_STAGES) }],
    };
  }

  const list: StageInList[] = [];
  const errors: StageError[] = [];
  names.forEach((name, row) => {
    const r = stageSchema.safeParse({ id: ids[row], name, weight: weights[row] });
    if (r.success) {
      const { id, name: parsedName, weight } = r.data;
      list.push(id ? { id, name: parsedName, weight } : { name: parsedName, weight });
      return;
    }
    for (const issue of r.error.issues) {
      const field = issue.path[0];
      errors.push({
        row,
        field: field === 'name' ? 'nome' : field === 'weight' ? 'peso' : 'lista',
        message: field === 'id' ? T.errors.checkStages : issue.message,
      });
    }
  });
  return errors.length > 0 ? { ok: false, errors } : { ok: true, list };
}

const progressSchema = z.object({
  stageId: z.uuid(),
  percent: percent(T.errors.percentRange),
  expected: percent(T.errors.percentRange),
});

export interface ProgressRead {
  stageId: string;
  percent: number;
  /** The value that was on screen when the sheet opened. */
  expected: number;
}

/** Reads the stage update sheet. */
export function readProgressForm(form: FormData): ProgressRead | undefined {
  const r = progressSchema.safeParse({
    stageId: form.get('etapaId'),
    percent: form.get('percentual') ?? '',
    expected: form.get('esperado') ?? '',
  });
  return r.success ? r.data : undefined;
}
