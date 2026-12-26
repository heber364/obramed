import 'server-only';
import { requireSession } from '@/auth/require-session';
import { readPdfPhotos, buildPdfDiary, resolvePdfPeriod, type PdfPhoto } from '@/domain/rules/diary-pdf';
import { storage } from '@/infra/storage';
import { data } from '@/infra/data';
import { generateDiaryPdf, fileName } from '../diary-pdf';
import { PDF_MESSAGES, diaryPdfRequest } from '../validation';

// GET /obras/[id]/diario/pdf/arquivo?periodo=dia|semana|mes|datas&dia=&de=&ate=&fotos=1&nomes=1
// Generates the diary PDF on the server (#74), only with data of the session's company.
// Pro only: Free gets 403 even when calling the route directly. A project of another
// company, archived or missing gives the same 404.

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
// Photos are heavy: there is time to read up to 124 thumbnails and build the PDF.
export const maxDuration = 60;

function text(message: string, status: number): Response {
  return new Response(message, {
    status,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

const PERIOD_ERRORS = {
  'datas-invalidas': PDF_MESSAGES.periodoInvalido,
  'datas-invertidas': PDF_MESSAGES.periodoInvertido,
  'periodo-longo': PDF_MESSAGES.periodoLongo,
} as const;

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  const { id } = await params;
  const search = Object.fromEntries(new URL(request.url).searchParams);
  const parsedQuery = diaryPdfRequest.safeParse(search);
  if (!parsedQuery.success) return text(PDF_MESSAGES.periodoInvalido, 400);

  const { periodo: choice, dia: day, de: from, ate: to } = parsedQuery.data;
  const period = resolvePdfPeriod({ choice, day, from, to });
  if ('error' in period) return text(PERIOD_ERRORS[period.error], 400);
  const options = { photos: parsedQuery.data.fotos === '1', names: parsedQuery.data.nomes === '1' };

  const result = await data().forCompany(session, (repos) =>
    buildPdfDiary(repos, id, period, options, new Date()),
  );
  if (result.status === 'so_pro') return text(PDF_MESSAGES.soPro, 403);
  if (result.status === 'sem_obra') return text(PDF_MESSAGES.semObra, 404);

  const { diary } = result;
  let photos = new Map<string, PdfPhoto>();
  if (diary.totalPhotos > 0) {
    const store = storage();
    // Without storage turned on, the PDF comes out with the "Foto indisponível" box.
    if (store)
      photos = await readPdfPhotos(
        store,
        diary.days.flatMap((d) => d.photos),
      );
  }

  const pdf = await generateDiaryPdf(diary, photos);
  return new Response(Buffer.from(pdf.bytes), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${fileName(diary.project, period.fileSuffix)}"`,
      'Cache-Control': 'private, no-store',
      'X-Paginas': String(pdf.pages),
      'X-Dias': String(diary.days.length),
      'X-Fotos': String(diary.totalPhotos),
    },
  });
}
