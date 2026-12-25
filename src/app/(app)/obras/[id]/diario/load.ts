import 'server-only';
import { notFound } from 'next/navigation';
import { requireSession } from '@/auth/require-session';
import type { Project, DiaryEntry } from '@/domain/entities';
import { timeline, type TimelinePage } from '@/domain/rules/diary';
import { crewToRepeat } from '@/domain/rules/crew';
import { linkExpired } from '@/domain/rules/owner-link';
import type { CompanyRepositories } from '@/domain/repositories';
import { data } from '@/infra/data';
import { planoDaTela } from '@/app/plans/load';
import { screenPhoto } from '../fotos/load';
import type { ScreenPhoto } from '../fotos/photo-helpers';
import { isValidDate, formatDate, todayInSaoPaulo } from '@/lib/dates';

// Reads of the diary screens (#14). A project that is archived, from another company or
// missing gives the same screen "Essa obra não está mais aqui".

/** The active project and the first page of the timeline, in a single transaction. */
export async function loadDiary(projectId: string): Promise<{ project: Project; page: TimelinePage }> {
  const session = await requireSession();
  const found = await data().forCompany(session, async (repos) => {
    const project = await repos.projects.find(projectId);
    if (!project || project.archivedAt) return undefined;
    const page = await timeline(repos, project.id);
    return page && { project, page };
  });
  if (!found) notFound();
  return found;
}

/** The active project and the day's entry, if any. Invalid date: not found. */
export async function loadDay(
  projectId: string,
  date: string,
): Promise<{ project: Project; diaryEntry: DiaryEntry | undefined }> {
  if (!isValidDate(date)) notFound();
  const session = await requireSession();
  const found = await data().forCompany(session, async (repos) => {
    const project = await repos.projects.find(projectId);
    if (!project || project.archivedAt) return undefined;
    return { project, diaryEntry: await repos.diary.findByDate(project.id, date) };
  });
  if (!found) notFound();
  return found;
}

/** Like loadDay, but a day without an entry also gives not found. */
export async function loadDayRecorded(
  projectId: string,
  date: string,
): Promise<{ project: Project; diaryEntry: DiaryEntry }> {
  const { project, diaryEntry } = await loadDay(projectId, date);
  if (!diaryEntry) notFound();
  return { project, diaryEntry };
}

/** Someone from the crew in the "Quem veio hoje" list. */
export interface MemberInDay {
  id: string;
  name: string;
  jobTitle: string;
}

/** What "Quem veio hoje" needs to open (#73). */
export interface FormCrew {
  /** Who is in the crew, plus who was removed but came on this day. */
  members: MemberInDay[];
  marked: string[];
  oneOff: number;
  /** Who came on the last earlier day with someone marked, only those still in the crew. */
  yesterday: string[];
}

async function formCrew(
  repos: CompanyRepositories,
  projectId: string,
  date: string,
  diaryEntry: DiaryEntry | undefined,
): Promise<FormCrew> {
  const all = await repos.crew.list({ withArchived: true });
  const attendance = diaryEntry ? await repos.crew.attendanceForEntry(diaryEntry.id) : [];
  const jobTitleOnDay = new Map(attendance.map((p) => [p.memberId, p.jobTitle]));
  const members = all
    .filter((p) => p.archivedAt === null || jobTitleOnDay.has(p.id))
    .map((p) => ({ id: p.id, name: p.name, jobTitle: jobTitleOnDay.get(p.id) ?? p.jobTitle }));
  return {
    members,
    marked: attendance.map((p) => p.memberId),
    oneOff: diaryEntry ? Math.max(0, diaryEntry.crewSize - attendance.length) : 0,
    yesterday: await crewToRepeat(repos, projectId, date),
  };
}

/** Photos linked to a diary day (#72), in gallery order. */
async function dayPhotos(
  repos: CompanyRepositories,
  projectId: string,
  date: string,
): Promise<ScreenPhoto[]> {
  return (await repos.photos.listForDay(projectId, date)).map(screenPhoto);
}

/** For the day form: the active project, the entry (if any), the crew and the day's photos. */
export async function loadDayForm(
  projectId: string,
  date: string,
  { onlyRecorded = false }: { onlyRecorded?: boolean } = {},
): Promise<{
  project: Project;
  diaryEntry: DiaryEntry | undefined;
  crew: FormCrew;
  photos: ScreenPhoto[];
}> {
  if (!isValidDate(date)) notFound();
  const session = await requireSession();
  const found = await data().forCompany(session, async (repos) => {
    const project = await repos.projects.find(projectId);
    if (!project || project.archivedAt) return undefined;
    const diaryEntry = await repos.diary.findByDate(project.id, date);
    if (onlyRecorded && !diaryEntry) return undefined;
    return {
      project,
      diaryEntry,
      crew: await formCrew(repos, project.id, date, diaryEntry),
      photos: await dayPhotos(repos, project.id, date),
    };
  });
  if (!found) notFound();
  return found;
}

/** What the "Compartilhar o diário" sheet needs (#74). */
export interface ShareDay {
  /** "16/03/2027" if the project has an active, unexpired owner link; null if not. */
  linkValidUntil: string | null;
  pro: boolean;
  trialUsed: boolean;
  canSubscribe: boolean;
}

/** Who was on site on the open day, with the role of the day, the day's photos and what Share needs. */
export async function loadDayOpen(
  projectId: string,
  date: string,
): Promise<{
  project: Project;
  diaryEntry: DiaryEntry;
  who: { name: string; jobTitle: string }[];
  share: ShareDay;
  photos: ScreenPhoto[];
}> {
  if (!isValidDate(date)) notFound();
  const session = await requireSession();
  const found = await data().forCompany(session, async (repos) => {
    const project = await repos.projects.find(projectId);
    if (!project || project.archivedAt) return undefined;
    const diaryEntry = await repos.diary.findByDate(project.id, date);
    if (!diaryEntry) return undefined;
    const attendance = await repos.crew.attendanceForEntry(diaryEntry.id);
    const names = new Map((await repos.crew.list({ withArchived: true })).map((p) => [p.id, p.name]));
    const who = attendance.map((p) => ({ name: names.get(p.memberId) ?? '', jobTitle: p.jobTitle }));
    const link = await repos.ownerLinks.current(project.id);
    const plan = await planoDaTela(repos, project.id);
    const share: ShareDay = {
      linkValidUntil: link && !linkExpired(link) ? formatDate(todayInSaoPaulo(link.validUntil)) : null,
      pro: plan.plano === 'pro',
      trialUsed: plan.testeUsado,
      canSubscribe: plan.podeAssinar,
    };
    return { project, diaryEntry, who, photos: await dayPhotos(repos, project.id, diaryEntry.date), share };
  });
  if (!found) notFound();
  return found;
}
