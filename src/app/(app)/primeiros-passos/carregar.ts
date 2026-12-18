import 'server-only';
import { exigirSessao } from '@/auth/exigir-sessao';
import { lerPrimeirosPassos, type PrimeirosPassos } from '@/dominio/regras/primeiros-passos';
import { dados } from '@/infra/dados';
import { listaFechada } from './fechada';

/** Os primeiros passos da empresa da sessão; null quando a pessoa fechou a lista neste aparelho. */
export async function carregarPrimeirosPassos(): Promise<PrimeirosPassos | null> {
  const sessao = await exigirSessao();
  if (await listaFechada(sessao.usuarioId)) return null;
  return dados().naEmpresa(sessao, (repos) => lerPrimeirosPassos(repos));
}
