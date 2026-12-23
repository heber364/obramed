import 'server-only';
import { exigirSessao } from '@/auth/require-session';
import { lerPrimeirosPassos, type PrimeirosPassos } from '@/domain/rules/first-steps';
import { dados } from '@/infra/data';
import { listaFechada } from './dismissed';

/** Os primeiros passos da empresa da sessão; null quando a pessoa fechou a lista neste aparelho. */
export async function carregarPrimeirosPassos(): Promise<PrimeirosPassos | null> {
  const sessao = await exigirSessao();
  if (await listaFechada(sessao.usuarioId)) return null;
  return dados().naEmpresa(sessao, (repos) => lerPrimeirosPassos(repos));
}
