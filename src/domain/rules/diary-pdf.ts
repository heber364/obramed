import type { FileStorage } from '../storage';
import type { Photo, Weather, JobTitleCount, DayAttendance } from '../entities';
import type { CompanyRepositories } from '../repositories';
import {
  isValidDate,
  formatDate,
  timeInSaoPaulo,
  todayInSaoPaulo,
  monthBounds,
  monthOf,
  monthName,
} from '@/lib/dates';
import { jobTitlesText } from './day-roles';
import { currentPlan } from './plans';

// Project diary PDF (#74, board D2-pdf). Pro only (decision by Héber on
// 18/12): Free shares through the owner link. Here live the period, the plan
// and what goes in from each day; the drawing stays with the route.
//
// The PDF never carries amounts or entries, and the crew goes out only by
// job title, unless whoever generates it ticks "Crew names".

/** Longest PDF period: the Vercel function has a time and memory limit. */
export const MAX_DAYS_IN_PDF = 31;

/** Photos per day in the PDF (D2-pdf-periodo: "up to 4 per day"). */
export const PHOTOS_PER_DAY_IN_PDF = 4;

/**
 * Ceiling on the bytes of thumbnails read for one PDF. 31 days × 4 thumbnails of
 * 400 px come to about 5 MB; the ceiling only holds back an abnormal case.
 */
export const MAX_PHOTO_BYTES = 24 * 1024 * 1024;

/** The screen options: the open day, its week, its month or two dates. */
export type PdfChoice = 'dia' | 'semana' | 'mes' | 'datas';

export interface PdfPeriodRequest {
  choice: PdfChoice;
  /** YYYY-MM-DD: the day the person came from. Base of "dia", "semana" and "mês". */
  day: string;
  /** Only for "datas", both inclusive. */
  from?: string;
  to?: string;
}

export interface PdfPeriod {
  from: string;
  to: string;
  /** "15/12/2026", "14/12 a 20/12/2026" or "Dezembro 2026". */
  label: string;
  /** Part of the file name: "2026-12-15", "2026-12" or "2026-12-14-a-2026-12-20". */
  fileSuffix: string;
}

export type PdfPeriodError = 'datas-invalidas' | 'datas-invertidas' | 'periodo-longo';

const DAY_MS = 86_400_000;

function addDays(date: string, n: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
}

/** How many days from `from` to `to`, both inclusive. */
export function daysInPeriod(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS) + 1;
}

/** "01/12 a 15/12/2026"; with different years, both full dates. */
export function labelForTwoDates(from: string, to: string): string {
  if (from === to) return formatDate(from);
  const start = from.slice(0, 4) === to.slice(0, 4) ? formatDate(from).slice(0, 5) : formatDate(from);
  return `${start} a ${formatDate(to)}`;
}

/** The week runs from Sunday to Saturday, as on the board ("14 a 20/12" for Monday 15/12). */
export function weekOf(day: string): { from: string; to: string } {
  const sunday = addDays(day, -new Date(`${day}T00:00:00Z`).getUTCDay());
  return { from: sunday, to: addDays(sunday, 6) };
}

export function resolvePdfPeriod(request: PdfPeriodRequest): PdfPeriod | { error: PdfPeriodError } {
  if (!isValidDate(request.day)) return { error: 'datas-invalidas' };
  switch (request.choice) {
    case 'dia':
      return {
        from: request.day,
        to: request.day,
        label: formatDate(request.day),
        fileSuffix: request.day,
      };
    case 'semana': {
      const { from: from, to: to } = weekOf(request.day);
      return { from: from, to: to, label: labelForTwoDates(from, to), fileSuffix: `${from}-a-${to}` };
    }
    case 'mes': {
      const month = monthOf(request.day);
      return { ...monthBounds(month), label: monthName(month), fileSuffix: month };
    }
    case 'datas': {
      const { from: from, to: to } = request;
      if (!from || !to || !isValidDate(from) || !isValidDate(to)) return { error: 'datas-invalidas' };
      if (from > to) return { error: 'datas-invertidas' };
      if (daysInPeriod(from, to) > MAX_DAYS_IN_PDF) return { error: 'periodo-longo' };
      return { from: from, to: to, label: labelForTwoDates(from, to), fileSuffix: `${from}-a-${to}` };
    }
  }
}

export interface PdfOptions {
  /** Photos of the day, up to PHOTOS_PER_DAY_IN_PDF. On by default. */
  photos: boolean;
  /** Names of who came. Off by default: without names, only the job title. */
  names: boolean;
}

export interface PdfDay {
  date: string;
  weather: Weather;
  /** Total people on the project that day. */
  crewSize: number;
  /** "1 mestre de obras, 2 pedreiros e 1 ajudante"; empty when nobody was marked. */
  crewLine: string;
  services: string;
  /** The photos that go in, already within the per-day limit. */
  photos: Photo[];
}

export interface PdfDiary {
  project: string;
  period: PdfPeriod;
  /** From newest to oldest, like the timeline. */
  days: PdfDay[];
  totalPhotos: number;
  /** "16/12/2026, 18h10" in São Paulo. */
  generatedAt: string;
}

export type PdfResult =
  | { status: 'pronto'; diary: PdfDiary }
  /** Archived project, from another company or nonexistent: the same answer. */
  | { status: 'sem_obra' }
  | { status: 'so_pro' };

/** Groups who came by job title, the most numerous first: "2 pedreiros, 1 servente". */
export function jobTitlesOfDay(attendance: readonly DayAttendance[]): JobTitleCount[] {
  const counts = new Map<string, JobTitleCount>();
  for (const p of attendance) {
    const key = p.jobTitle.trim().toLocaleLowerCase('pt-BR');
    const current = counts.get(key);
    if (current) current.count += 1;
    else counts.set(key, { jobTitle: p.jobTitle.trim(), count: 1 });
  }
  return [...counts.values()].sort(
    (a, b) => b.count - a.count || a.jobTitle.localeCompare(b.jobTitle, 'pt-BR'),
  );
}

/** "Ana (pedreira), Bruno (servente) e 2 ajudantes", only when names are requested. */
export function lineWithNames(
  attendance: readonly DayAttendance[],
  names: ReadonlyMap<string, string>,
  crewSize: number,
): string {
  if (attendance.length === 0) return '';
  const parts = attendance.map((p) => {
    const name = names.get(p.memberId);
    return name ? `${name} (${p.jobTitle.trim().toLocaleLowerCase('pt-BR')})` : p.jobTitle.trim();
  });
  const unregistered = crewSize - attendance.length;
  if (unregistered > 0) parts.push(unregistered === 1 ? '1 ajudante' : `${unregistered} ajudantes`);
  return parts.length === 1 ? parts[0]! : `${parts.slice(0, -1).join(', ')} e ${parts.at(-1)}`;
}

/** "16/12/2026, 18h10". */
export function generationTime(now: Date): string {
  return `${formatDate(todayInSaoPaulo(now))}, ${timeInSaoPaulo(now)}`;
}

/**
 * Gathers the project diary in the period, inside `forCompany`. The plan is
 * checked here, on the server, before reading any day: Free gets `so_pro` even
 * when calling the route directly.
 */
export async function buildPdfDiary(
  repos: CompanyRepositories,
  projectId: string,
  period: PdfPeriod,
  options: PdfOptions,
  now: Date,
): Promise<PdfResult> {
  if (currentPlan(await repos.subscription.forCompany(), now) !== 'pro') return { status: 'so_pro' };
  const project = await repos.projects.find(projectId);
  if (!project || project.archivedAt) return { status: 'sem_obra' };

  // The period has at most 31 days, so 31 entries before the day after the end cover them all.
  const entries = (
    await repos.diary.list(project.id, { before: addDays(period.to, 1), limit: MAX_DAYS_IN_PDF })
  ).filter((r) => r.date >= period.from && r.date <= period.to);

  const names = options.names
    ? new Map((await repos.crew.list({ withArchived: true })).map((p) => [p.id, p.name]))
    : new Map<string, string>();

  const days: PdfDay[] = [];
  for (const r of entries) {
    const attendance = await repos.crew.attendanceForEntry(r.id);
    const photos = options.photos
      ? (await repos.photos.listForDay(project.id, r.date)).slice(0, PHOTOS_PER_DAY_IN_PDF)
      : [];
    days.push({
      date: r.date,
      weather: r.weather,
      crewSize: r.crewSize,
      crewLine: options.names
        ? lineWithNames(attendance, names, r.crewSize)
        : jobTitlesText(jobTitlesOfDay(attendance), r.crewSize),
      services: r.services,
      photos: photos,
    });
  }

  return {
    status: 'pronto',
    diary: {
      project: project.name,
      period: period,
      days: days,
      totalPhotos: days.reduce((sum, d) => sum + d.photos.length, 0),
      generatedAt: generationTime(now),
    },
  };
}

/** Bytes of a thumbnail the PDF can embed (PDFKit only reads JPEG and PNG). */
export interface PdfPhoto {
  bytes: Uint8Array;
}

async function readAll(stream: ReadableStream<Uint8Array>): Promise<Uint8Array> {
  const parts: Uint8Array[] = [];
  let total = 0;
  const reader = stream.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    total += value.length;
  }
  const output = new Uint8Array(total);
  let pos = 0;
  for (const p of parts) {
    output.set(p, pos);
    pos += p.length;
  }
  return output;
}

/**
 * Reads the thumbnails (400 px, already reduced on the phone) of the photos that
 * go in, a few at a time. A photo missing from storage, or in a format the PDF
 * cannot read, is left out without taking the PDF down.
 */
export async function readPdfPhotos(
  storage: FileStorage,
  photos: readonly Photo[],
  concurrently = 6,
): Promise<Map<string, PdfPhoto>> {
  const loaded = new Map<string, PdfPhoto>();
  const queue = photos.filter((f) => f.thumbnailType === 'image/jpeg' || f.thumbnailType === 'image/png');
  let bytesRead = 0;
  let next = 0;
  async function work(): Promise<void> {
    while (next < queue.length) {
      const photo = queue[next++]!;
      if (bytesRead + photo.thumbnailSize > MAX_PHOTO_BYTES) continue;
      bytesRead += photo.thumbnailSize;
      try {
        const object = await storage.read(photo.thumbnailKey);
        if (object) loaded.set(photo.id, { bytes: await readAll(object.bytes) });
      } catch {
        // A photo that did not come does not stop the rest of the PDF.
      }
    }
  }
  await Promise.all(Array.from({ length: Math.max(1, concurrently) }, work));
  return loaded;
}
