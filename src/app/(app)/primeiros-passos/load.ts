import 'server-only';
import { requireSession } from '@/auth/require-session';
import { readFirstSteps, type FirstSteps } from '@/domain/rules/first-steps';
import { dados } from '@/infra/data';
import { listaFechada } from './dismissed';

/** Os primeiros passos da empresa da sessão; null quando a pessoa fechou a lista neste aparelho. */
export async function carregarPrimeirosPassos(): Promise<FirstSteps | null> {
  const sessao = await requireSession();
  if (await listaFechada(sessao.userId)) return null;
  return dados().forCompany(sessao, (repos) => readFirstSteps(repos));
}
