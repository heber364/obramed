'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { requireSession } from '@/auth/require-session';
import {
  updateStageProgress,
  createStagesFromTemplate,
  saveStagesOfActiveProject,
  type ListResult,
} from '@/domain/rules/stages';
import { data } from '@/infra/data';
import { progress as T } from '@/i18n/pt-BR/progress';
import { readProgressForm, readStagesForm, type StageError } from './validation';

// Physical progress actions (issue #16). Same pattern as the other features:
// 1. requireSession()  2. validate with zod  3. read/write only through
// data().forCompany(session, ...). The project id comes from the form, but the
// repository only accepts a project and stage of the session's company.

const idSchema = z.uuid();
const NO_PROJECT = T.errors.noProject;
const CHANGED = T.errors.changedMeanwhile;
const VANISHED = T.errors.noStage;

function updateScreens(projectId: string) {
  revalidatePath(`/obras/${projectId}`, 'layout');
}

export interface StagesState {
  /** General message, in the top notice or the sum bar. */
  error?: string;
  /** Errors by row and field. */
  errors?: StageError[];
}

function listError(r: Exclude<ListResult, { ok: true }>): StagesState {
  if (r.reason === 'lista') return { error: r.notice };
  if (r.reason === 'mudou') return { error: CHANGED };
  if (r.reason === 'ja_tem_etapas') return { error: T.errors.alreadyHasStages };
  if (r.reason === 'so_no_pro') return { error: T.errors.onlyPro };
  return { error: NO_PROJECT };
}

export async function saveStages(previous: StagesState, form: FormData): Promise<StagesState> {
  const session = await requireSession();
  const projectId = idSchema.safeParse(form.get('obraId'));
  if (!projectId.success) return { error: NO_PROJECT };
  const read = readStagesForm(form);
  if (!read.ok) return { error: read.errors[0]?.message ?? T.errors.checkStages, errors: read.errors };

  const r = await data().forCompany(session, (repos) =>
    saveStagesOfActiveProject(repos, projectId.data, read.list),
  );
  if (!r.ok) return listError(r);

  updateScreens(projectId.data);
  redirect(`/obras/${projectId.data}/avanco?salvas=1`);
}

/** "Use these stages" on the single-story house template preview. */
export async function applySingleStoryHouseTemplate(
  previous: StagesState,
  form: FormData,
): Promise<StagesState> {
  const session = await requireSession();
  const projectId = idSchema.safeParse(form.get('obraId'));
  if (!projectId.success) return { error: NO_PROJECT };

  const r = await data().forCompany(session, (repos) => createStagesFromTemplate(repos, projectId.data));
  // A second tap (or another person before) does not duplicate: go back to progress.
  if (!r.ok && r.reason !== 'ja_tem_etapas') return listError(r);

  updateScreens(projectId.data);
  redirect(`/obras/${projectId.data}/avanco${r.ok ? `?criadas=${r.stages.length}` : ''}`);
}

export interface ProgressState {
  error?: string;
  /** Failed to save: the stage stays as it was and the person can try again. */
  failed?: boolean;
  /**
   * Someone changed the stage after the sheet opened. Nothing was saved; the screen
   * shows the new value and who changed it.
   */
  changedBefore?: { percent: number; byName: string | null };
}

const FAILED = T.errors.saveFailed;

/** "Save" button of the stage update sheet. */
export async function updateProgress(previous: ProgressState, form: FormData): Promise<ProgressState> {
  const session = await requireSession();
  const read = readProgressForm(form);
  if (!read) return { error: FAILED, failed: true };

  let result: Awaited<ReturnType<typeof updateStageProgress>>;
  try {
    result = await data().forCompany(session, (repos) =>
      updateStageProgress(repos, read.stageId, read.percent, read.expected),
    );
  } catch {
    // The sheet stays open with the chosen value. No data in the log.
    return { error: FAILED, failed: true };
  }
  if (!result) return { error: VANISHED };
  const { status, stage } = result;
  if (status === 'mudou_antes') {
    return { changedBefore: { percent: stage.percentComplete, byName: stage.updatedByName } };
  }

  updateScreens(stage.projectId);
  // The notice "Revestimentos em 60%. A obra está em 63%." reads the values from the database
  // by stage id; the URL carries no value.
  redirect(`/obras/${stage.projectId}/avanco${status === 'salvo' ? `?atualizada=${stage.id}` : ''}`);
}
