import 'server-only';
import { notFound } from 'next/navigation';
import { exigirSessao } from '@/auth/exigir-sessao';
import type { Obra } from '@/dominio/entidades';
import { resumirTotais, type Resumo } from '@/dominio/regras/lancamentos';
import { dados } from '@/infra/dados';

/**
 * Obra ativa da empresa da sessão, ou a tela "Essa obra não está mais aqui".
 * Id de outra empresa, id inválido e obra arquivada dão a mesma resposta: a
 * tela não revela que a obra existe.
 */
export async function buscarObraAtiva(id: string): Promise<Obra> {
  const sessao = await exigirSessao();
  const obra = await dados().naEmpresa(sessao, (repos) => repos.obras.buscar(id));
  if (!obra || obra.arquivadaEm) notFound();
  return obra;
}

/** A obra ativa e o que entrou, saiu e sobrou desde o começo, numa transação só. */
export async function buscarObraAtivaComResumo(id: string): Promise<{ obra: Obra; resumo: Resumo }> {
  const sessao = await exigirSessao();
  const achado = await dados().naEmpresa(sessao, async (repos) => {
    const obra = await repos.obras.buscar(id);
    if (!obra || obra.arquivadaEm) return undefined;
    const totais = await repos.lancamentos.totaisPorCategoria({ obraId: obra.id });
    return { obra, resumo: resumirTotais(totais) };
  });
  if (!achado) notFound();
  return achado;
}
