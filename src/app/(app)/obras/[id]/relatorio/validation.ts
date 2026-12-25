import { z } from 'zod';

// What the screen sends to the PDF route, through the URL. The date is checked again
// in resolvePeriod (a day that does not exist, start after end).

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const reportRequest = z.object({
  periodo: z.enum(['mes', 'mes-anterior', 'inicio', 'datas']),
  de: date.optional(),
  ate: date.optional(),
});

export type ReportRequest = z.infer<typeof reportRequest>;
