'use server';

import { revalidatePath } from 'next/cache';
import { redirect, RedirectType } from 'next/navigation';
import { z } from 'zod';
import { requireSession } from '@/auth/require-session';
import {
  updateEntryOfActiveProject,
  entryOfActiveProject,
  postToActiveProject,
  type EntryResult,
} from '@/domain/rules/entries';
import { data } from '@/infra/data';
import { monthOf } from '@/lib/dates';
import { readEntryForm, type EntryErrors, type EntryRead } from '../lancar/validation';
import { money as T } from '@/i18n/pt-BR/money';

// Income and expense actions (issue #12). Same pattern as the projects:
// 1. requireSession()  2. validate with zod  3. read/write only through
// data().forCompany(session, ...). The company comes from the session. The project id comes from the
// form, but the repository only accepts a project of the session's company.

export interface EntryState {
  /** General message, at the top of the screen. */
  error?: string;
  /** One error per field. */
  errors?: EntryErrors;
}

const idSchema = z.uuid();
const VANISHED = T.errors.entryGone;
const NO_PROJECT = T.errors.projectGone;
const STAGE_ONLY_IN_PRO = T.errors.stageProOnly;
const INVALID_STAGE = T.errors.stageInvalid;

/** The error state of an entry refused by the rule (issue 105: stage). */
function rejectionState(r: Exclude<EntryResult, { ok: true }>, nothing: string): EntryState {
  if (r.reason === 'etapa_so_no_pro')
    return { error: STAGE_ONLY_IN_PRO, errors: { etapaId: STAGE_ONLY_IN_PRO } };
  if (r.reason === 'etapa_invalida') return { error: INVALID_STAGE, errors: { etapaId: INVALID_STAGE } };
  return { error: nothing };
}

function errorsSummary(errors: EntryErrors): string {
  return Object.values(errors)[0] ?? T.errors.checkData;
}

/** The form fields (in Portuguese) become the domain fields. */
function toDomain(l: EntryRead) {
  return {
    type: l.type,
    category: l.category,
    amountCents: l.amountCents,
    date: l.date,
    description: l.description,
    ...(l.stageId !== undefined && { stageId: l.stageId }),
  };
}

function updateScreens(projectId: string) {
  revalidatePath(`/obras/${projectId}`, 'layout');
}

export async function post(previous: EntryState, form: FormData): Promise<EntryState> {
  const session = await requireSession();
  const projectId = idSchema.safeParse(form.get('obraId'));
  if (!projectId.success) return { error: NO_PROJECT };
  const read = readEntryForm(form);
  if (!read.ok) return { error: errorsSummary(read.errors), errors: read.errors };

  const result = await data().forCompany(session, (repos) =>
    postToActiveProject(repos, { projectId: projectId.data, ...toDomain(read.entry) }),
  );
  if (!result.ok) return rejectionState(result, NO_PROJECT);
  const { entry } = result;

  updateScreens(entry.projectId);
  // The notice "Despesa de R$ … lançada." reads the amount from the database by id; the URL
  // carries no value.
  // replace: the saved screen takes the place of Post (page or sheet). Back
  // does not reopen an entry that was already saved.
  redirect(
    `/obras/${entry.projectId}/financeiro?mes=${monthOf(entry.date)}&lancado=${entry.id}`,
    RedirectType.replace,
  );
}

export async function changeEntry(previous: EntryState, form: FormData): Promise<EntryState> {
  const session = await requireSession();
  const id = idSchema.safeParse(form.get('id'));
  if (!id.success) return { error: VANISHED };
  const read = readEntryForm(form);
  if (!read.ok) return { error: errorsSummary(read.errors), errors: read.errors };

  const result = await data().forCompany(session, (repos) =>
    updateEntryOfActiveProject(repos, id.data, toDomain(read.entry)),
  );
  if (!result.ok) return rejectionState(result, VANISHED);
  const changed = result.entry;

  updateScreens(changed.projectId);
  redirect(`/obras/${changed.projectId}/financeiro/${changed.id}?salvo=1`, RedirectType.replace);
}

/**
 * Deletes, recording who and when. The Undo of the success notice uses this
 * same action, with desfazer=1, and goes back to the list without a delete notice.
 */
export async function deleteEntry(previous: EntryState, form: FormData): Promise<EntryState> {
  const session = await requireSession();
  const id = idSchema.safeParse(form.get('id'));
  if (!id.success) return { error: VANISHED };
  const undo = form.get('desfazer') === '1';

  const deleted = await data().forCompany(session, async (repos) => {
    const entry = await entryOfActiveProject(repos, id.data);
    if (!entry || !(await repos.entries.delete(entry.id))) return undefined;
    return entry;
  });
  if (!deleted) return { error: VANISHED };

  updateScreens(deleted.projectId);
  const notice = undo ? 'desfeito=1' : 'excluido=1';
  redirect(`/obras/${deleted.projectId}/financeiro?mes=${monthOf(deleted.date)}&${notice}`);
}

/** The Undo of the success notice: the same deletion, called directly from the form. */
export async function undoEntry(form: FormData): Promise<void> {
  form.set('desfazer', '1');
  await deleteEntry({}, form);
}
