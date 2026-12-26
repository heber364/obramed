import 'server-only';
import { requireSession } from '@/auth/require-session';
import { projectReport } from '@/domain/rules/report';
import { report as T } from '@/i18n/pt-BR/report';
import { data } from '@/infra/data';
import { todayInSaoPaulo } from '@/lib/dates';
import { generatePdfFinance } from '../financial-pdf';
import { reportRequest } from '../validation';

// GET /obras/[id]/relatorio/pdf?periodo=mes|mes-anterior|inicio|datas&de=&ate=
// Generates the PDF on the server, only with data of the session's company (issue #12). A project
// from another company, archived or nonexistent gives the same 404.

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function text(message: string, status: number): Response {
  return new Response(message, {
    status,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  const { id } = await params;
  const search = Object.fromEntries(new URL(request.url).searchParams);
  const parsedQuery = reportRequest.safeParse(search);
  if (!parsedQuery.success) return text(T.errors.invalidPeriod, 400);

  const { periodo: choice, de: from, ate: to } = parsedQuery.data;
  const found = await data().forCompany(session, (repos) =>
    projectReport(repos, id, { choice, from, to }, todayInSaoPaulo(), new Date()),
  );
  if (!found) return text(T.errors.noProject, 404);
  if ('error' in found) return text(T.errors.invalidPeriod, 400);

  const pdf = await generatePdfFinance(found.report);
  const name = `obramed-relatorio-${found.period.fileSuffix}.pdf`;
  return new Response(Buffer.from(pdf.bytes), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${name}"`,
      'Cache-Control': 'private, no-store',
      'X-Paginas': String(pdf.pages),
    },
  });
}
