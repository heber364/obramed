import 'server-only';
import { requireSession } from '@/auth/require-session';
import { expensesSummary } from '@/domain/rules/report';
import { data } from '@/infra/data';
import { todayInSaoPaulo } from '@/lib/dates';
import { reportRequest } from '../validation';

// GET /obras/[id]/relatorio/resumo?periodo=mes|mes-anterior|inicio|datas&de=&ate=
// The "Despesas de [mês]" card of the report screen (issue 105), in JSON. Only with
// data of the session's company; the per-stage sum only comes on Pro (the rule decides).

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const NO_CACHE = { 'Cache-Control': 'private, no-store' };

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  const { id } = await params;
  const parsedQuery = reportRequest.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!parsedQuery.success) return Response.json({ erro: 'periodo' }, { status: 400, headers: NO_CACHE });

  const { periodo: choice, de: from, ate: to } = parsedQuery.data;
  const summary = await data().forCompany(session, (repos) =>
    expensesSummary(repos, id, { choice, from, to }, todayInSaoPaulo(), new Date()),
  );
  if (!summary) return Response.json({ erro: 'obra' }, { status: 404, headers: NO_CACHE });
  if ('error' in summary) return Response.json({ erro: 'periodo' }, { status: 400, headers: NO_CACHE });
  return Response.json(summary, { headers: NO_CACHE });
}
