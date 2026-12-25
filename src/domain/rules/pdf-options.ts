import type { CompanyRepositories } from '../repositories';
import { MAX_DAYS_IN_PDF, PHOTOS_PER_DAY_IN_PDF, resolvePdfPeriod, type PdfPeriod } from './diary-pdf';

// "Diary PDF" screen (#74, board D2-pdf-periodo): how many recorded days
// and how many photos go in each ready-made option (this day, this week, this
// month), so the person sees the size of the PDF before generating it.

export type ReadyChoice = 'dia' | 'semana' | 'mes';

export interface OptionCount {
  period: PdfPeriod;
  days: number;
  /** Photos that go in the PDF: up to PHOTOS_PER_DAY_IN_PDF for each recorded day. */
  photos: number;
}

export type OptionCounts = Record<ReadyChoice, OptionCount>;

const CHOICES: readonly ReadyChoice[] = ['dia', 'semana', 'mes'];

/**
 * Runs inside `forCompany`. `day` was already validated (YYYY-MM-DD). One read
 * of the diary and one of the photos cover the three options: the month and the
 * week of the day fit in 37 days.
 */
export async function countPdfOptions(
  repos: Pick<CompanyRepositories, 'diary' | 'photos'>,
  projectId: string,
  day: string,
): Promise<OptionCounts> {
  const periods = CHOICES.map((choice) => {
    const p = resolvePdfPeriod({ choice: choice, day: day });
    if ('error' in p) throw new Error('Dia inválido para o PDF.');
    return [choice, p] as const;
  });
  const from = periods.reduce((min, [, p]) => (p.from < min ? p.from : min), day);
  const to = periods.reduce((max, [, p]) => (p.to > max ? p.to : max), day);

  const afterEnd = new Date(Date.parse(`${to}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  const entries = await repos.diary.list(projectId, {
    before: afterEnd,
    limit: MAX_DAYS_IN_PDF + 7,
  });
  const dates = entries.map((r) => r.date).filter((d) => d >= from && d <= to);

  const photosPerDay = new Map<string, number>();
  for (const photo of await repos.photos.list(projectId)) {
    if (photo.diaryDate < from || photo.diaryDate > to) continue;
    photosPerDay.set(photo.diaryDate, (photosPerDay.get(photo.diaryDate) ?? 0) + 1);
  }

  const counts = {} as OptionCounts;
  for (const [choice, period] of periods) {
    const ofPeriod = dates.filter((d) => d >= period.from && d <= period.to);
    counts[choice] = {
      period: period,
      days: ofPeriod.length,
      photos: ofPeriod.reduce((sum, d) => sum + Math.min(PHOTOS_PER_DAY_IN_PDF, photosPerDay.get(d) ?? 0), 0),
    };
  }
  return counts;
}
