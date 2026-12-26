import 'server-only';
import { notFound } from 'next/navigation';
import { requireSession } from '@/auth/require-session';
import type { Category, Entry, Project, EntryType } from '@/domain/entities';
import { isCategoryOfType, isEntryType, summarizeTotals, type Summary } from '@/domain/rules/entries';
import { data } from '@/infra/data';
import { monthBounds } from '@/lib/dates';

export interface Filter {
  type: EntryType;
  category: Category;
}

/** "despesa.material" → filter; anything else → no filter. */
export function readFilter(text: string | undefined): Filter | undefined {
  const [type, category] = (text ?? '').split('.');
  if (!isEntryType(type) || !isCategoryOfType(type, category)) return undefined;
  return { type, category };
}

export function filterText(f: Filter): string {
  return `${f.type}.${f.category}`;
}

export interface MoneyScreen {
  project: Project;
  summary: Summary;
  entries: Entry[];
  /** Sum of the list when there is a filter. */
  filterTotalCents: number;
  posted: Entry | undefined;
}

/** Everything the month list shows, in a single transaction and of the session's company. */
export async function loadMoney(
  projectId: string,
  month: string,
  filter: Filter | undefined,
  postedId: string | undefined,
): Promise<MoneyScreen> {
  const session = await requireSession();
  const screen = await data().forCompany(session, async (repos) => {
    const project = await repos.projects.find(projectId);
    if (!project || project.archivedAt) return undefined;
    const period = { projectId: project.id, ...monthBounds(month) };
    const totals = await repos.entries.totalsByCategory(period);
    const entries = await repos.entries.list({
      ...period,
      ...(filter && { type: filter.type, category: filter.category }),
    });
    const posted = postedId ? await repos.entries.find(postedId) : undefined;
    return {
      project,
      summary: summarizeTotals(totals),
      entries,
      filterTotalCents: entries.reduce((sum, l) => sum + l.amountCents, 0),
      posted: posted?.projectId === project.id ? posted : undefined,
    };
  });
  if (!screen) notFound();
  return screen;
}

/**
 * An entry of the active project, of the session's company. Invalid id, from another
 * company, deleted or from another project give the same "não está mais aqui" screen.
 */
export async function loadEntry(
  projectId: string,
  entryId: string,
): Promise<{ project: Project; entry: Entry }> {
  const session = await requireSession();
  const found = await data().forCompany(session, async (repos) => {
    const project = await repos.projects.find(projectId);
    if (!project || project.archivedAt) return undefined;
    const entry = await repos.entries.find(entryId);
    if (!entry || entry.projectId !== project.id) return undefined;
    return { project, entry };
  });
  if (!found) notFound();
  return found;
}
