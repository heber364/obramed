import 'server-only';
import { requireSession } from '@/auth/require-session';
import { expensesSummary } from '@/domain/rules/report';
import { dados } from '@/infra/data';
import { todayInSaoPaulo } from '@/lib/dates';
import { pedidoDoRelatorio } from '../validation';

// GET /obras/[id]/relatorio/resumo?periodo=mes|mes-anterior|inicio|datas&de=&ate=
// O card "Despesas de [mês]" da tela do relatório (issue 105), em JSON. Só com
// dados da empresa da sessão; a soma por etapa só vem no Pro (a regra decide).

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SEM_CACHE = { 'Cache-Control': 'private, no-store' };

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const sessao = await requireSession();
  const { id } = await params;
  const pedido = pedidoDoRelatorio.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!pedido.success) return Response.json({ erro: 'periodo' }, { status: 400, headers: SEM_CACHE });

  const { periodo: escolha, de, ate } = pedido.data;
  const resumo = await dados().forCompany(sessao, (repos) =>
    expensesSummary(repos, id, { choice: escolha, from: de, to: ate }, todayInSaoPaulo(), new Date()),
  );
  if (!resumo) return Response.json({ erro: 'obra' }, { status: 404, headers: SEM_CACHE });
  if ('error' in resumo) return Response.json({ erro: 'periodo' }, { status: 400, headers: SEM_CACHE });
  return Response.json(resumo, { headers: SEM_CACHE });
}
