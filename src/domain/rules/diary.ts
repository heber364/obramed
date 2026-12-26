import type {
  DiaryEntryChanges,
  Weather,
  NewDiaryEntry,
  Project,
  DiaryEntry,
  DiaryEntryResult,
} from '../entities';
import { labels } from '@/i18n/pt-BR/labels';
import type { CompanyRepositories } from '../repositories';

// Project diary rules (#14). Everything here runs inside `forCompany`, so it
// only sees the session's company.

export const MAX_CREW_SIZE = 999;
export const MAX_SERVICES_LENGTH = 500;
/** How many days the timeline loads at a time. */
export const DAYS_PER_PAGE = 20;

export interface WeatherOption {
  value: Weather;
  label: string;
}

/** In the order of the screen buttons. */
export const WEATHERS: readonly WeatherOption[] = [
  { value: 'sol', label: labels.weather.sun },
  { value: 'nublado', label: labels.weather.cloudy },
  { value: 'chuva', label: labels.weather.rain },
  { value: 'chuva_forte', label: labels.weather.heavyRain },
];

export function isWeather(text: unknown): text is Weather {
  return WEATHERS.some((c) => c.value === text);
}

export function weatherLabel(weather: Weather): string {
  return WEATHERS.find((c) => c.value === weather)?.label ?? weather;
}

/** "1 pessoa", "6 pessoas", "Ninguém". */
export function crewText(crewSize: number): string {
  if (crewSize === 0) return labels.crew.nobody;
  return crewSize === 1 ? labels.crew.onePerson : labels.crew.people(crewSize);
}

const activeProject = (project: Project | undefined): project is Project =>
  project !== undefined && project.archivedAt === null;

/**
 * sem_obra: archived project, from another company or nonexistent (the same
 * answer for all three). data_futura: the diary only records up to today.
 */
export type DiaryResult = DiaryEntryResult | { status: 'sem_obra' } | { status: 'data_futura' };

/** Records the day on an active project. `today` is today's date in São Paulo. */
export async function createDiaryEntry(
  repos: CompanyRepositories,
  created: NewDiaryEntry,
  today: string,
): Promise<DiaryResult> {
  if (created.date > today) return { status: 'data_futura' };
  if (!activeProject(await repos.projects.find(created.projectId))) return { status: 'sem_obra' };
  return (await repos.diary.create(created)) ?? { status: 'sem_obra' };
}

/**
 * Edits the entry of day `date` of the active project. It can change the date;
 * if the new one already has an entry, dia_ja_registrado comes back and nothing
 * changes. An entry that vanished gives sem_obra, like an archived project: the
 * screen sends the person back to the diary.
 */
export async function editDiaryEntry(
  repos: CompanyRepositories,
  projectId: string,
  date: string,
  changes: DiaryEntryChanges,
  today: string,
): Promise<DiaryResult> {
  if (changes.date !== undefined && changes.date > today) return { status: 'data_futura' };
  const entry = await entryOfActiveProject(repos, projectId, date);
  if (!entry) return { status: 'sem_obra' };
  return (await repos.diary.update(entry.id, changes)) ?? { status: 'sem_obra' };
}

/** The day's entry, if the project is active. */
export async function entryOfActiveProject(
  repos: CompanyRepositories,
  projectId: string,
  date: string,
): Promise<DiaryEntry | undefined> {
  if (!activeProject(await repos.projects.find(projectId))) return undefined;
  return repos.diary.findByDate(projectId, date);
}

export interface TimelinePage {
  entries: DiaryEntry[];
  /** Date to ask for the next page, or undefined if there are no more. */
  nextBefore: string | undefined;
}

/**
 * One page of the timeline, from the newest day to the oldest. It asks for one
 * extra day to know whether there is a page after. undefined if the project is
 * not active.
 */
export async function timeline(
  repos: CompanyRepositories,
  projectId: string,
  before?: string,
): Promise<TimelinePage | undefined> {
  if (!activeProject(await repos.projects.find(projectId))) return undefined;
  const loaded = await repos.diary.list(projectId, {
    ...(before !== undefined && { before: before }),
    limit: DAYS_PER_PAGE + 1,
  });
  const entries = loaded.slice(0, DAYS_PER_PAGE);
  const hasMore = loaded.length > DAYS_PER_PAGE;
  return { entries: entries, nextBefore: hasMore ? entries.at(-1)?.date : undefined };
}
