import { z } from 'zod';
import { dailyLog as T } from '@/i18n/pt-BR/daily-log';

// What the screen sends to the diary PDF route, through the URL (#74). The dates
// are checked again in resolvePdfPeriod (a day that does not exist, start
// after end, more than 31 days).

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
/** A checked box arrives as "1"; an unchecked one does not arrive. */
const box = z.enum(['0', '1']).optional();

export const diaryPdfRequest = z.object({
  periodo: z.enum(['dia', 'semana', 'mes', 'datas']),
  dia: date,
  de: date.optional(),
  ate: date.optional(),
  fotos: box,
  nomes: box,
});

export type DiaryPdfRequest = z.infer<typeof diaryPdfRequest>;

export const PDF_MESSAGES = {
  periodoInvalido: T.pdf.errors.invalidPeriod,
  periodoInvertido: T.pdf.errors.invertedPeriod,
  periodoLongo: T.pdf.errors.periodTooLong,
  soPro: T.pdf.errors.proOnly,
  semObra: T.pdf.errors.noProject,
} as const;
