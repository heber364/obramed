import { CategoryChoice } from '@/app/(app)/obras/[id]/lancar/category-picker';
import { loadChoice } from '@/app/(app)/obras/[id]/lancar/load-screens';
import { PostSheet } from '@/app/(app)/obras/[id]/lancar/entry-sheet';
import { sheetTitle } from '@/app/(app)/obras/[id]/lancar/sheet-format';
import { requireEditableProject } from '@/app/plans/read-only';

// Post sheet, step 1 (type and category), opened over the current screen.

export default async function CategorySheet({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tipo?: string; editar?: string }>;
}) {
  const { id } = await params;
  const {
    project: project,
    entry: entry,
    destination: destination,
    initialType: initialType,
  } = await loadChoice(id, await searchParams);
  await requireEditableProject(project.id);
  return (
    <PostSheet title={sheetTitle(entry ? 'trocar' : 'categoria')} sub={project.name}>
      <CategoryChoice destination={destination} initialType={initialType} />
    </PostSheet>
  );
}
