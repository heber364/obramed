import 'server-only';
import { redirect } from 'next/navigation';
import type { Category, Entry, Project, EntryType } from '@/domain/entities';
import { isCategoryOfType, isEntryType, categoryLabel } from '@/domain/rules/entries';
import { todayInSaoPaulo } from '@/lib/dates';
import { findActiveProject } from '../find-project';
import { loadEntry } from '../financeiro/load';
import { loadStageField } from './valor/load-stage';
import type { AmountFormProps } from './valor/amount-form';

// Data of the three Post screens (category, amount and edit). The same screens
// open as their own page (saved link, reload) and as a sheet on the current
// screen (issue 117); both versions read from here. The caller checks that the
// project is editable with exigirObraEditavel.

export interface ChoiceData {
  project: Project;
  entry?: Entry;
  /** Screen that receives ?tipo=&categoria= (the amount of a new entry, or the edit). */
  destination: string;
  /** Para onde o ✕ leva na página própria. */
  close: string;
  initialType: EntryType;
}

export async function loadChoice(
  id: string,
  { tipo: type, editar: edit }: { tipo?: string; editar?: string },
): Promise<ChoiceData> {
  const { project, entry } = edit
    ? await loadEntry(id, edit)
    : { project: await findActiveProject(id), entry: undefined };
  const editHref = entry && `/obras/${project.id}/financeiro/${entry.id}/editar`;
  return {
    project,
    entry,
    destination: editHref ?? `/obras/${project.id}/lancar/valor`,
    close: editHref ?? `/obras/${project.id}/financeiro`,
    initialType: type === 'receita' ? 'receita' : 'despesa',
  };
}

/** The amount of a new entry. Type and category come from the URL and are checked here and again on save. */
export async function loadAmount(
  id: string,
  { tipo: type, categoria: category }: { tipo?: string; categoria?: string },
): Promise<{ project: Project; props: AmountFormProps }> {
  const project = await findActiveProject(id);
  if (!isEntryType(type) || !isCategoryOfType(type, category)) {
    redirect(`/obras/${project.id}/lancar${type === 'receita' ? '?tipo=receita' : ''}`);
  }
  return {
    project,
    props: {
      projectId: project.id,
      type,
      category,
      categoryLabel: categoryLabel(type, category),
      today: todayInSaoPaulo(),
      stage: type === 'despesa' ? await loadStageField(project.id) : undefined,
    },
  };
}

/**
 * Edit reopens the amount already filled in. Whoever taps "trocar" picks another
 * category and comes back with ?tipo=&categoria=. Type and category from the URL count only if
 * they are a valid pair; the server checks again on save.
 */
export async function loadEdit(
  id: string,
  entryId: string,
  request: { tipo?: string; categoria?: string },
): Promise<{ project: Project; props: AmountFormProps }> {
  const { project, entry } = await loadEntry(id, entryId);
  let type: EntryType = entry.type;
  let category: Category = entry.category;
  if (isEntryType(request.tipo) && isCategoryOfType(request.tipo, request.categoria)) {
    type = request.tipo;
    category = request.categoria;
  }
  return {
    project,
    props: {
      projectId: project.id,
      type,
      category,
      categoryLabel: categoryLabel(type, category),
      today: todayInSaoPaulo(),
      stage: type === 'despesa' ? await loadStageField(project.id, entry) : undefined,
      edit: {
        id: entry.id,
        amountCents: entry.amountCents,
        date: entry.date,
        description: entry.description,
        type: entry.type,
        category: entry.category,
      },
    },
  };
}
