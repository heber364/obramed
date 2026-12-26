import type { Stage, StageInList, ProgressChange, Project, ProgressResult } from '../entities';
import type { CompanyRepositories } from '../repositories';
import { errors } from '@/i18n/pt-BR/errors';
import { labels } from '@/i18n/pt-BR/labels';
import { currentPlan } from './plans';

// Rules for the physical progress of the project (issue #16). The database checks
// each weight and percentage between 0 and 100 again (migration 0004); the sum of
// weights equal to 100 is up to this code, because the list is saved whole and the sum only closes at the end.

export const TOTAL_WEIGHT = 100;
/** Buttons and slider move in steps of 5; when typing, any integer from 0 to 100 holds (issue #71). */
export const PROGRESS_STEP = 5;
export const MAX_STAGES = 40;
export const NAME_MAX = 60;

export interface WeightAndProgress {
  weight: number;
  percentComplete: number;
}

/**
 * Project %: sum of weight × percentage ÷ 100, rounded down (62.9 becomes 62).
 * A project without stages returns null: it was not measured, which is different
 * from 0%. The project only shows 100% when all stages are at 100%, even if a
 * stage of weight 0 is missing.
 */
export function projectPercent(stages: readonly WeightAndProgress[]): number | null {
  if (stages.length === 0) return null;
  let sum = 0;
  for (const e of stages) sum += e.weight * e.percentComplete;
  const percent = Math.min(TOTAL_WEIGHT, Math.floor(sum / TOTAL_WEIGHT));
  if (percent === TOTAL_WEIGHT && stages.some((e) => e.percentComplete < 100)) return TOTAL_WEIGHT - 1;
  return percent;
}

/**
 * One tap on −5 or +5. Off the 5 grid (after typing 37), the tap goes to the
 * nearest multiple of 5 in that direction: 37 goes up to 40 and down to 35. On
 * the grid, it moves a full 5. It always stays between 0 and 100.
 */
export function stepProgress(value: number, direction: 1 | -1): number {
  const next =
    direction === 1
      ? Math.floor(value / PROGRESS_STEP) * PROGRESS_STEP + PROGRESS_STEP
      : Math.ceil(value / PROGRESS_STEP) * PROGRESS_STEP - PROGRESS_STEP;
  return Math.max(0, Math.min(100, next));
}

/** Reads what the person typed: an integer from 0 to 100, or null if it is not. */
export function readTypedPercent(text: string): number | null {
  const cleaned = text.trim();
  if (!/^\d{1,3}$/.test(cleaned)) return null;
  const value = Number(cleaned);
  return value <= 100 ? value : null;
}

/** How many stages are at 100%. */
export function readyStages(stages: readonly WeightAndProgress[]): number {
  return stages.filter((e) => e.percentComplete === 100).length;
}

/** "4 de 12 etapas prontas", "1 de 1 etapa pronta". */
export function readyStagesText(stages: readonly WeightAndProgress[]): string {
  const total = stages.length;
  return labels.stages.readyCount(readyStages(stages), total);
}

export function weightSum(list: readonly { weight: number }[]): number {
  return list.reduce((sum, e) => sum + e.weight, 0);
}

export interface SumStatus {
  sum: number;
  ok: boolean;
  /** Notice text when the sum does not close at 100; null when it closes. */
  notice: string | null;
}

/** "Soma 95%: faltam 5%. Ajuste os pesos para fechar 100%." or "passam 5%". */
export function sumStatus(list: readonly { weight: number }[]): SumStatus {
  const sum = weightSum(list);
  if (sum === TOTAL_WEIGHT) return { sum: sum, ok: true, notice: null };
  const difference = Math.abs(TOTAL_WEIGHT - sum);
  const verb =
    sum < TOTAL_WEIGHT ? (difference === 1 ? 'falta' : 'faltam') : difference === 1 ? 'passa' : 'passam';
  return {
    sum: sum,
    ok: false,
    notice: errors.stages.sumOff(sum, verb, difference),
  };
}

/** Checks the whole list before saving. The name and the range of each weight already come from zod. */
export function checkStageList(list: readonly StageInList[]): string | null {
  if (list.length === 0) return errors.stages.atLeastOne;
  if (list.length > MAX_STAGES) return errors.stages.tooMany(MAX_STAGES);
  return sumStatus(list).notice;
}

/**
 * Starting point for a single-storey house. The weights are a design proposal;
 * it is worth Héber or an engineer checking them.
 */
export const SINGLE_STOREY_HOUSE_TEMPLATE: readonly StageInList[] = [
  { name: labels.stageModel.preliminaryWork, weight: 3 },
  { name: labels.stageModel.foundation, weight: 10 },
  { name: labels.stageModel.structure, weight: 15 },
  { name: labels.stageModel.masonry, weight: 12 },
  { name: labels.stageModel.roof, weight: 10 },
  { name: labels.stageModel.electrical, weight: 8 },
  { name: labels.stageModel.plumbing, weight: 8 },
  { name: labels.stageModel.coverings, weight: 12 },
  { name: labels.stageModel.floors, weight: 8 },
  { name: labels.stageModel.frames, weight: 6 },
  { name: labels.stageModel.painting, weight: 5 },
  { name: labels.stageModel.cleaningAndHandover, weight: 3 },
];

const activeProject = (project: Project | undefined): project is Project =>
  project !== undefined && project.archivedAt === null;

export type ListResult =
  | { ok: true; stages: Stage[] }
  | { ok: false; reason: 'sem_obra' | 'mudou' | 'ja_tem_etapas' }
  /** Creating stages and changing weights is Pro (#75). Free uses the template. */
  | { ok: false; reason: 'so_no_pro' }
  | { ok: false; reason: 'lista'; notice: string };

/**
 * Saves the active project's stage list. Refuses a sum different from 100. If
 * some stage of the list vanished (someone else removed it), nothing changes and
 * 'mudou' comes back. Runs inside `forCompany`. Pro only: on Free, the project
 * uses the template.
 */
export async function saveStagesOfActiveProject(
  repos: CompanyRepositories,
  projectId: string,
  list: readonly StageInList[],
  now: Date = new Date(),
): Promise<ListResult> {
  if (currentPlan(await repos.subscription.forCompany(), now) !== 'pro')
    return { ok: false, reason: 'so_no_pro' };
  return writeList(repos, projectId, list);
}

async function writeList(
  repos: CompanyRepositories,
  projectId: string,
  list: readonly StageInList[],
): Promise<ListResult> {
  const notice = checkStageList(list);
  if (notice) return { ok: false, reason: 'lista', notice: notice };
  if (!activeProject(await repos.projects.find(projectId))) return { ok: false, reason: 'sem_obra' };
  const stages = await repos.stages.saveList(projectId, [...list]);
  if (!stages) return { ok: false, reason: 'mudou' };
  return { ok: true, stages: stages };
}

/**
 * Creates the stages of the single-storey house template, all at 0%. Only on an
 * active project that still has no stages, so a second tap does not duplicate the list.
 */
export async function createStagesFromTemplate(
  repos: CompanyRepositories,
  projectId: string,
): Promise<ListResult> {
  if (!activeProject(await repos.projects.find(projectId))) return { ok: false, reason: 'sem_obra' };
  if ((await repos.stages.list(projectId)).length > 0) return { ok: false, reason: 'ja_tem_etapas' };
  // The template holds on both plans.
  return writeList(repos, projectId, SINGLE_STOREY_HOUSE_TEMPLATE);
}

export interface ProgressUpdated extends ProgressResult {
  /** Project % before and after; equal when nothing was saved. */
  projectBefore: number | null;
  projectAfter: number | null;
}

/**
 * Changes how much of the stage is done. A removed stage, from another company or
 * from an archived project comes back as undefined. With `expected` different from
 * the current value, nothing is saved and 'mudou_antes' comes back with the stage as it is now.
 */
export async function updateStageProgress(
  repos: CompanyRepositories,
  stageId: string,
  percent: number,
  expected?: number,
): Promise<ProgressUpdated | undefined> {
  const stage = await repos.stages.find(stageId);
  if (!stage || !activeProject(await repos.projects.find(stage.projectId))) return undefined;
  const projectBefore = projectPercent(await repos.stages.list(stage.projectId));
  const result = await repos.stages.updateProgress(stageId, percent, expected);
  if (!result) return undefined;
  const projectAfter =
    result.status === 'salvo' ? projectPercent(await repos.stages.list(stage.projectId)) : projectBefore;
  return { ...result, projectBefore: projectBefore, projectAfter: projectAfter };
}

/** The project % if the stage goes to `percent`, for the line "A obra vai de 62% para 63%". */
export function projectPercentWith(
  stages: readonly (WeightAndProgress & { id: string })[],
  stageId: string,
  percent: number,
): number | null {
  return projectPercent(stages.map((e) => (e.id === stageId ? { ...e, percentComplete: percent } : e)));
}

/**
 * The project % at the start of the day: each stage changed today goes back to the
 * value before the day's first change (the history keeps the "from").
 */
export function percentAtStartOfDay(
  stages: readonly (WeightAndProgress & { id: string })[],
  histories: ReadonlyMap<string, readonly ProgressChange[]>,
  startOfDay: Date,
): number | null {
  return projectPercent(
    stages.map((e) => {
      const today = (histories.get(e.id) ?? []).filter((m) => m.createdAt >= startOfDay);
      const first = today.reduce<ProgressChange | undefined>(
        (more, m) => (!more || m.createdAt < more.createdAt ? m : more),
        undefined,
      );
      return first ? { ...e, percentComplete: first.from } : e;
    }),
  );
}

/** "Subiu de 62% hoje", "Desceu de 64% hoje" or null when it did not change. */
export function dayVariation(atStart: number | null, now: number | null): string | null {
  if (atStart === null || now === null || atStart === now) return null;
  return labels.stages.changeToday(now > atStart, atStart);
}
