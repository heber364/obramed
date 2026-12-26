import { requireEditableProject } from '@/app/plans/read-only';
import { todayInSaoPaulo } from '@/lib/dates';
import { loadDayForm } from '../load';
import { DayForm } from '../day-form';
import { rowDay } from '../diary-helpers';

/** Home screen shortcut: today's day, new or already filled in to edit. */
export default async function TodayDay({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const today = todayInSaoPaulo();
  const { project, diaryEntry, crew, photos } = await loadDayForm(id, today);
  // Read-only project on Free (#75): this screen only serves to change.
  await requireEditableProject(project.id);
  return (
    <DayForm
      projectId={project.id}
      projectName={project.name}
      today={today}
      crew={crew}
      photos={photos}
      {...(diaryEntry && { edit: rowDay(diaryEntry) })}
    />
  );
}
