import { loadAmount } from '@/app/(app)/obras/[id]/lancar/load-screens';
import { PostSheet } from '@/app/(app)/obras/[id]/lancar/entry-sheet';
import { sheetTitle } from '@/app/(app)/obras/[id]/lancar/sheet-format';
import { AmountForm } from '@/app/(app)/obras/[id]/lancar/valor/amount-form';
import { requireEditableProject } from '@/app/plans/read-only';

// Post sheet, step 2 (the amount), opened over the current screen.

export default async function AmountSheet({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tipo?: string; categoria?: string }>;
}) {
  const { id } = await params;
  const { project: project, props } = await loadAmount(id, await searchParams);
  await requireEditableProject(project.id);
  return (
    <PostSheet title={sheetTitle('valor')} sub={project.name} high>
      <AmountForm {...props} />
    </PostSheet>
  );
}
