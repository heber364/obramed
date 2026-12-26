import { requireEditableProject } from '@/app/plans/read-only';
import { loadAmount } from '../load-screens';
import { AmountForm } from './amount-form';

// Tap 3: the amount. Type and category come from the URL and are checked here and
// again on the server on save. Own page; in the sheet, @folha/(.)lancar/valor.

export default async function EntryAmount({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tipo?: string; categoria?: string }>;
}) {
  const { id } = await params;
  const { project, props } = await loadAmount(id, await searchParams);
  //   // Read-only project on Free (#75): this screen only serves to change.
  await requireEditableProject(project.id);
  return <AmountForm {...props} />;
}
