import { requireEditableProject } from '@/app/plans/read-only';
import { todayInSaoPaulo } from '@/lib/dates';
import { notFound } from 'next/navigation';
import { loadDayForm } from '../../load';
import { DayForm } from '../../day-form';
import { rowDay } from '../../diary-helpers';

export default async function EditDay({ params }: { params: Promise<{ id: string; date: string }> }) {
  const { id, date: data } = await params;
  const { project, diaryEntry, crew, photos } = await loadDayForm(id, data, { onlyRecorded: true });
  if (!diaryEntry) notFound();
  // Read-only project on Free (#75): this screen only serves to change.
  await requireEditableProject(project.id);
  return (
    <DayForm
      projectId={project.id}
      projectName={project.name}
      today={todayInSaoPaulo()}
      edit={rowDay(diaryEntry)}
      crew={crew}
      photos={photos}
    />
  );
}
