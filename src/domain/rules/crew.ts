import type { NewCrewMember, CrewMember, DayAttendance } from '../entities';
import { labels } from '@/i18n/pt-BR/labels';
import type { CompanyRepositories } from '../repositories';
import { MAX_CREW_SIZE, entryOfActiveProject } from './diary';

// Account crew and "Who came today" (#73). Design in the issue: the crew belongs
// to the account and serves every project (decision by Héber, 18/12). On a day,
// the person marks who came and adds the "others without registration"; the
// entry's crew size becomes marked + unregistered. Whoever registers nobody
// keeps just the number, which becomes all "unregistered".

export const NAME_MAX = 80;
export const JOB_TITLE_MAX = 60;
/** Registry limit, so an account does not grow forever. */
export const CREW_MEMBERS_MAX = 200;

/** Chips on the screen, in this order. "Outra" opens the "Which job title?" field. */
export const SUGGESTED_JOB_TITLES = labels.crew.suggestedRoles;

/** Trims the ends; null if name or job title are empty or too long. */
export function cleanMember(data: NewCrewMember): NewCrewMember | null {
  const name = data.name.trim();
  const jobTitle = data.jobTitle.trim();
  if (name === '' || jobTitle === '' || name.length > NAME_MAX || jobTitle.length > JOB_TITLE_MAX)
    return null;
  return { name: name, jobTitle: jobTitle };
}

export type MemberResult =
  | { status: 'salva'; member: CrewMember }
  | { status: 'invalida' }
  | { status: 'equipe_cheia' }
  | { status: 'sem_pessoa' };

export async function addCrewMember(repos: CompanyRepositories, data: NewCrewMember): Promise<MemberResult> {
  const cleaned = cleanMember(data);
  if (!cleaned) return { status: 'invalida' };
  if ((await repos.crew.list()).length >= CREW_MEMBERS_MAX) return { status: 'equipe_cheia' };
  return { status: 'salva', member: await repos.crew.create(cleaned) };
}

/** sem_pessoa: does not exist, belongs to another company or was already removed from the crew. */
export async function editCrewMember(
  repos: CompanyRepositories,
  id: string,
  data: NewCrewMember,
): Promise<MemberResult> {
  const cleaned = cleanMember(data);
  if (!cleaned) return { status: 'invalida' };
  const member = await repos.crew.update(id, cleaned);
  return member ? { status: 'salva', member: member } : { status: 'sem_pessoa' };
}

/** The past days where the person appears stay the same. */
export async function removeCrewMember(repos: CompanyRepositories, id: string): Promise<boolean> {
  return repos.crew.archive(id);
}

export type RestoreResult = 'voltou' | 'sem_pessoa' | 'equipe_cheia';

/** Puts back someone who was removed ("Fora da equipe"), within the registry limit. */
export async function restoreCrewMember(repos: CompanyRepositories, id: string): Promise<RestoreResult> {
  if ((await repos.crew.list()).length >= CREW_MEMBERS_MAX) return 'equipe_cheia';
  return (await repos.crew.restore(id)) ? 'voltou' : 'sem_pessoa';
}

export interface Attendance {
  /** Who was marked, with the job title of the day. */
  members: DayAttendance[];
  /** "Others without registration". */
  unregistered: number;
}

/** Who came on the day of the active project; undefined if the day was not recorded. */
export async function attendanceOfDay(
  repos: CompanyRepositories,
  projectId: string,
  date: string,
): Promise<Attendance | undefined> {
  const entry = await entryOfActiveProject(repos, projectId, date);
  if (!entry) return undefined;
  const members = await repos.crew.attendanceForEntry(entry.id);
  return { members: members, unregistered: Math.max(0, entry.crewSize - members.length) };
}

export type AttendanceResult = 'salva' | 'sem_registro' | 'lista_invalida';

/**
 * Saves who came on day `date` of the active project and sets the crew size
 * to marked + unregistered. Only people in the crew get in; someone removed
 * later may stay on a day they were already on, so editing an old day does not
 * erase anyone. sem_registro: the day was not recorded, or the project is not
 * active.
 */
export async function saveAttendance(
  repos: CompanyRepositories,
  projectId: string,
  date: string,
  attendance: { memberIds: readonly string[]; unregistered: number },
): Promise<AttendanceResult> {
  const ids = [...new Set(attendance.memberIds)];
  const total = ids.length + attendance.unregistered;
  if (!Number.isInteger(attendance.unregistered) || attendance.unregistered < 0 || total > MAX_CREW_SIZE)
    return 'lista_invalida';
  const entry = await entryOfActiveProject(repos, projectId, date);
  if (!entry) return 'sem_registro';
  const alreadyInDay = new Set((await repos.crew.attendanceForEntry(entry.id)).map((p) => p.memberId));
  const inCrew = new Set((await repos.crew.list()).map((p) => p.id));
  if (!ids.every((id) => inCrew.has(id) || alreadyInDay.has(id))) return 'lista_invalida';
  if (!(await repos.crew.saveAttendance(entry.id, ids))) return 'lista_invalida';
  if (total !== entry.crewSize) {
    const r = await repos.diary.update(entry.id, { crewSize: total });
    if (r?.status !== 'salvo') return 'sem_registro';
  }
  return 'salva';
}

/**
 * For "Repeat yesterday's crew": who came on the last earlier day that has
 * someone marked, only those still in the crew. It saves nothing; the screen
 * ticks them and the person checks before saving.
 */
export async function crewToRepeat(
  repos: CompanyRepositories,
  projectId: string,
  date: string,
): Promise<string[]> {
  const project = await repos.projects.find(projectId);
  if (!project || project.archivedAt !== null) return [];
  const inCrew = new Set((await repos.crew.list()).map((p) => p.id));
  return (await repos.crew.previousAttendance(projectId, date)).filter((id) => inCrew.has(id));
}
