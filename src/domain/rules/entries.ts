import type {
  EntryChanges,
  Category,
  Entry,
  NewEntry,
  Project,
  EntryType,
  TotalByCategory,
} from '../entities';
import type { CompanyRepositories } from '../repositories';
import { labels } from '@/i18n/pt-BR/labels';
import { currentPlan, hasExpenseByStage } from './plans';

// Rules for income and expenses (issue #12). The database checks the
// categories and the amount range again (migration 0003); here is what the screen uses.

/** The screen keypad ceiling: R$ 9.999.999,99. */
export const MAX_AMOUNT_CENTS = 999_999_999;

export interface CategoryOption {
  value: Category;
  label: string;
}

/** In the order of the screen buttons. */
export const CATEGORIES: Record<EntryType, readonly CategoryOption[]> = {
  despesa: [
    { value: 'material', label: labels.category.material },
    { value: 'mao_de_obra', label: labels.category.labor },
    { value: 'projeto_e_taxas', label: labels.category.designAndFees },
    { value: 'equipamento', label: labels.category.equipment },
    { value: 'outros', label: labels.category.other },
  ],
  receita: [
    { value: 'parcela_caixa', label: labels.category.financingInstallment },
    { value: 'recurso_proprio', label: labels.category.ownFunds },
    { value: 'outros', label: labels.category.other },
  ],
};

export function isEntryType(text: unknown): text is EntryType {
  return text === 'despesa' || text === 'receita';
}

export function isCategoryOfType(type: EntryType, category: unknown): category is Category {
  return CATEGORIES[type].some((c) => c.value === category);
}

export function categoryLabel(type: EntryType, category: Category): string {
  return CATEGORIES[type].find((c) => c.value === category)?.label ?? labels.category.other;
}

export interface Summary {
  incomeCents: number;
  expenseCents: number;
  /** Can be negative. */
  balanceCents: number;
}

export function summarizeTotals(totals: readonly TotalByCategory[]): Summary {
  let income = 0;
  let expense = 0;
  for (const t of totals) {
    if (t.type === 'receita') income += t.totalCents;
    else expense += t.totalCents;
  }
  return { incomeCents: income, expenseCents: expense, balanceCents: income - expense };
}

export interface CategoryRow extends CategoryOption {
  count: number;
  totalCents: number;
}

/** All categories of the type, in screen order, with zero where there was no entry. */
export function totalsOfType(totals: readonly TotalByCategory[], type: EntryType): CategoryRow[] {
  return CATEGORIES[type].map((c) => {
    const t = totals.find((x) => x.type === type && x.category === c.value);
    return { ...c, count: t?.count ?? 0, totalCents: t?.totalCents ?? 0 };
  });
}

const activeProject = (project: Project | undefined): project is Project =>
  project !== undefined && project.archivedAt === null;

export type EntryResult =
  | { ok: true; entry: Entry }
  /** Archived project (or entry), from another company or nonexistent: the same answer. */
  | { ok: false; reason: 'sem_obra' | 'sem_lancamento' }
  /** Tying an expense to a stage is Pro only (issue 105), even if the form is sent by hand. */
  | { ok: false; reason: 'etapa_so_no_pro' }
  /** The stage is not an active stage of the project, or the entry is income. */
  | { ok: false; reason: 'etapa_invalida' };

async function hasPro(repos: CompanyRepositories, now: Date): Promise<boolean> {
  return hasExpenseByStage(currentPlan(await repos.subscription.forCompany(), now));
}

/** New stage for the expense: only active and from the same project. An archived one cannot go on a new expense. */
async function activeStageOfProject(repos: CompanyRepositories, stageId: string, projectId: string) {
  const stage = await repos.stages.find(stageId);
  return stage !== undefined && stage.projectId === projectId;
}

/**
 * Posts only on an active project of the company. An archived project, from
 * another company or nonexistent, gives the same 'sem_obra'. With a stage, only
 * on Pro, only on an expense and only an active stage of the same project. Runs
 * inside `forCompany`.
 */
export async function postToActiveProject(
  repos: CompanyRepositories,
  created: NewEntry,
  now: Date = new Date(),
): Promise<EntryResult> {
  if (!activeProject(await repos.projects.find(created.projectId))) return { ok: false, reason: 'sem_obra' };
  const stageId = created.stageId ?? null;
  if (stageId !== null) {
    if (created.type !== 'despesa') return { ok: false, reason: 'etapa_invalida' };
    if (!(await hasPro(repos, now))) return { ok: false, reason: 'etapa_so_no_pro' };
    if (!(await activeStageOfProject(repos, stageId, created.projectId)))
      return { ok: false, reason: 'etapa_invalida' };
  }
  const entry = await repos.entries.create({ ...created, stageId: stageId });
  return entry ? { ok: true, entry: entry } : { ok: false, reason: 'sem_obra' };
}

/** The entry, if it exists and its project is still active. */
export async function entryOfActiveProject(
  repos: CompanyRepositories,
  id: string,
): Promise<Entry | undefined> {
  const entry = await repos.entries.find(id);
  if (!entry || !activeProject(await repos.projects.find(entry.projectId))) return undefined;
  return entry;
}

/**
 * Updates an entry of an active project. `stageId` undefined keeps the stage as
 * it is, including on Free and including if it was archived: editing another
 * field never silently erases the link. Changing or removing the stage is Pro only.
 * Income has no stage: turning into income removes the stage. Runs inside `forCompany`.
 */
export async function updateEntryOfActiveProject(
  repos: CompanyRepositories,
  id: string,
  changes: EntryChanges,
  now: Date = new Date(),
): Promise<EntryResult> {
  const current = await entryOfActiveProject(repos, id);
  if (!current) return { ok: false, reason: 'sem_lancamento' };
  const { stageId: requested, ...rest } = changes;
  const type = changes.type ?? current.type;

  let stageId: string | null | undefined;
  if (type === 'receita') {
    if (requested !== undefined && requested !== null) return { ok: false, reason: 'etapa_invalida' };
    stageId = current.stageId === null ? undefined : null;
  } else if (requested !== undefined && requested !== current.stageId) {
    if (!(await hasPro(repos, now))) return { ok: false, reason: 'etapa_so_no_pro' };
    if (requested !== null && !(await activeStageOfProject(repos, requested, current.projectId)))
      return { ok: false, reason: 'etapa_invalida' };
    stageId = requested;
  }

  const updated = await repos.entries.update(id, {
    ...rest,
    ...(stageId !== undefined && { stageId: stageId }),
  });
  return updated ? { ok: true, entry: updated } : { ok: false, reason: 'sem_lancamento' };
}
