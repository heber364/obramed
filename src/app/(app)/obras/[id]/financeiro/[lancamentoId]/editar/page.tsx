import { requireEditableProject } from '@/app/plans/read-only';
import { loadEdit } from '../../../lancar/load-screens';
import { AmountForm } from '../../../lancar/valor/amount-form';

// Edit reopens the amount screen already filled in (own page; tapping
// Edit on the detail opens the same screen in the Post sheet).

export default async function EditEntry({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; lancamentoId: string }>;
  searchParams: Promise<{ tipo?: string; categoria?: string }>;
}) {
  const { id, lancamentoId: entryId } = await params;
  const { project, props } = await loadEdit(id, entryId, await searchParams);
  // Read-only project on Free (#75): this screen only serves to change.
  await requireEditableProject(project.id);
  return <AmountForm {...props} />;
}
