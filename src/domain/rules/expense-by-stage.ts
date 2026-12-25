import type { Stage, EntryFilter, TotalByStage } from '../entities';
import { labels } from '@/i18n/pt-BR/labels';
import type { CompanyRepositories } from '../repositories';
import { currentPlan, hasExpenseByStage, type Plan } from './plans';

// Expense tied to a project stage (issue 105). Pro-only feature, checked on the
// server: Free does not save or change a stage and does not receive the sum by
// stage. The links already saved stay in the database when the account goes back
// to Free, and show up again if it subscribes once more.

/** The name of the row for expenses without a stage, in the report and in the choice. */
export const NO_STAGE = labels.noStage;

/**
 * Order of the totals by stage: active ones in the Progress order, then the archived
 * ones (by the order they had and by name) and "Sem etapa" always at the end.
 */
export function orderOfTotalsByStage(a: TotalByStage, b: TotalByStage): number {
  if ((a.stageId === null) !== (b.stageId === null)) return a.stageId === null ? 1 : -1;
  if (a.archived !== b.archived) return a.archived ? 1 : -1;
  return (
    (a.position ?? 0) - (b.position ?? 0) ||
    (a.name ?? '').localeCompare(b.name ?? '', 'pt-BR') ||
    (a.stageId ?? '').localeCompare(b.stageId ?? '')
  );
}

export interface StageRow {
  /** null is the "Sem etapa" row. */
  stageId: string | null;
  /** Current stage name, or "Sem etapa". The screen adds "(arquivada)". */
  name: string;
  archived: boolean;
  count: number;
  totalCents: number;
  /** Share of the expense total, in tenths of a percentage point: 382 = 38.2%. */
  tenthsOfPercent: number;
}

function tenths(part: number, total: number): number {
  return total > 0 ? Math.round((part * 1000) / total) : 0;
}

/**
 * The rows of the total by stage (design of issue 105): all active stages, in the
 * Progress order, including the ones with zero; archived ones only if they had
 * expenses in the period; and "Sem etapa" always at the end. No money disappears:
 * the sum of the rows is the expense total.
 */
export function rowsByStage(
  totals: readonly TotalByStage[],
  activeStages: readonly Pick<Stage, 'id' | 'name'>[],
): StageRow[] {
  const byId = new Map(totals.map((t) => [t.stageId, t]));
  const total = totals.reduce((sum, t) => sum + t.totalCents, 0);
  const row = (
    stageId: string | null,
    name: string,
    archived: boolean,
    t: TotalByStage | undefined,
  ): StageRow => ({
    stageId: stageId,
    name: name,
    archived: archived,
    count: t?.count ?? 0,
    totalCents: t?.totalCents ?? 0,
    tenthsOfPercent: tenths(t?.totalCents ?? 0, total),
  });

  const active = activeStages.map((e) => row(e.id, e.name, false, byId.get(e.id)));
  const ids = new Set(activeStages.map((e) => e.id));
  // Stages with expenses that are not in the active list: the archived ones (and one
  // archived between the two reads). They already come in the right order.
  const others = totals
    .filter((t) => t.stageId !== null && !ids.has(t.stageId))
    .map((t) => row(t.stageId, t.name ?? NO_STAGE, true, t));
  return [...active, ...others, row(null, NO_STAGE, false, byId.get(null))];
}

/**
 * The total expenses by stage in the period, inside `forCompany`. null on Free:
 * the sum by stage is Pro, and the rule holds here, not only on the screen.
 */
export async function expensesByStage(
  repos: CompanyRepositories,
  filter: Omit<EntryFilter, 'type' | 'category'>,
  now: Date,
): Promise<StageRow[] | null> {
  if (!hasExpenseByStage(currentPlan(await repos.subscription.forCompany(), now))) return null;
  const totals = await repos.entries.totalsByStage(filter);
  const active = await repos.stages.list(filter.projectId);
  return rowsByStage(totals, active);
}

export interface StageChoice {
  plan: Plan;
  /** Active stages of the project, in the Progress order. An archived one does not show. */
  stages: Stage[];
  /**
   * The stage the field shows when posting: the one from the last expense of this
   * project, if still active (null is "Sem etapa"). On Free, always null.
   */
  initial: string | null;
}

/** What the Stage field of the expense form needs, inside `forCompany`. */
export async function stageChoice(
  repos: CompanyRepositories,
  projectId: string,
  now: Date,
): Promise<StageChoice> {
  const plan = currentPlan(await repos.subscription.forCompany(), now);
  const stages = await repos.stages.list(projectId);
  const initial = hasExpenseByStage(plan) ? await repos.entries.lastExpenseStage(projectId) : null;
  return { plan: plan, stages: stages, initial: initial };
}
