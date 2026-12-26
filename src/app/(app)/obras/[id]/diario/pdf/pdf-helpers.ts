import { dailyLog as T } from '@/i18n/pt-BR/daily-log';
import { dayAndMonth, lowercaseMonthName, weekdayAndDate } from '@/lib/dates';
import type { PdfPeriod } from '@/domain/rules/diary-pdf';

// Calculations of the "PDF do diário" screen and the "Compartilhar o diário" sheet (#74,
// boards D2-compartilhar and D2-pdf-periodo). No server or pdfkit: the browser
// screen uses them too.

export function daysRecorded(n: number): string {
  return T.pdf.daysRecorded(n);
}

export function photosText(n: number): string {
  return T.pdf.photoCount(n);
}

/** "13 a 19/12"; if the week goes from one month to another, "29/11 a 05/12". */
export function weekLabel(from: string, to: string): string {
  return from.slice(5, 7) === to.slice(5, 7)
    ? T.pdf.dateRange(from.slice(8, 10), dayAndMonth(to))
    : T.pdf.dateRange(dayAndMonth(from), dayAndMonth(to));
}

/** The bottom line of each ready option: "Terça, 15/12 · 1 dia registrado". */
export function optionDetail(choice: 'dia' | 'semana' | 'mes', period: PdfPeriod, days: number): string {
  const when =
    choice === 'dia'
      ? weekdayAndDate(period.from)
      : choice === 'semana'
        ? weekLabel(period.from, period.to)
        : lowercaseMonthName(period.from.slice(0, 7));
  return T.pdf.join(when, daysRecorded(days));
}

/** "Até 4 por dia · 31 fotos". In "Escolher datas" the count only comes out in the PDF. */
export function photosDetail(byDay: number, total: number | null): string {
  return total === null ? T.pdf.upToPerDay(byDay) : T.pdf.join(T.pdf.upToPerDay(byDay), photosText(total));
}

/** "4,1 MB" or "820 KB". */
export function fileSize(bytes: number): string {
  if (bytes < 1024 * 1024) return T.pdf.kilobytes(Math.max(1, Math.round(bytes / 1024)));
  return T.pdf.megabytes(
    (bytes / (1024 * 1024)).toLocaleString('pt-BR', { maximumFractionDigits: 1, minimumFractionDigits: 1 }),
  );
}

/** "12 dias · 31 fotos · 4,1 MB"; without photos, without the photos part. */
export function fileSummary(days: number, photos: number, bytes: number): string {
  const parts = [T.pdf.dayCount(days)];
  if (photos > 0) parts.push(photosText(photos));
  parts.push(fileSize(bytes));
  return T.pdf.join(...parts);
}
