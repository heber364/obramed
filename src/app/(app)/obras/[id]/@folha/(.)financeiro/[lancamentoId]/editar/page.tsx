import { loadEdit } from '@/app/(app)/obras/[id]/lancar/load-screens';
import { PostSheet } from '@/app/(app)/obras/[id]/lancar/entry-sheet';
import { sheetTitle } from '@/app/(app)/obras/[id]/lancar/sheet-format';
import { AmountForm } from '@/app/(app)/obras/[id]/lancar/valor/amount-form';
import { requireEditableProject } from '@/app/plans/read-only';

// Edit an entry in the Post sheet: the same component as a new entry,
// already on the amount step with everything filled in (decision of 20/12 in the issue).

export default async function EditSheet({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; lancamentoId: string }>;
  searchParams: Promise<{ tipo?: string; categoria?: string }>;
}) {
  const { id, lancamentoId: entryId } = await params;
  const { project, props } = await loadEdit(id, entryId, await searchParams);
  await requireEditableProject(project.id);
  return (
    <PostSheet title={sheetTitle('editar', props.type)} sub={project.name} high>
      <AmountForm {...props} />
    </PostSheet>
  );
}
