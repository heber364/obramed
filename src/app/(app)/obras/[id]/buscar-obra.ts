import 'server-only';
import { notFound } from 'next/navigation';
import { exigirSessao } from '@/auth/exigir-sessao';
import type { Etapa, Obra } from '@/dominio/entidades';
import { resumirTotais, type Resumo } from '@/dominio/regras/lancamentos';
import { dados } from '@/infra/dados';
import { obraEstaSoConsulta } from '@/app/planos/so-consulta';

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

/**
 * A obra ativa, o que entrou, saiu e sobrou desde o começo, as etapas do
 * avanço e quantas fotos tem, numa transação só.
 */
export async function buscarObraAtivaComResumo(
  id: string,
): Promise<{ obra: Obra; resumo: Resumo; etapas: Etapa[]; fotos: number }> {
  const sessao = await exigirSessao();
  const achado = await dados().naEmpresa(sessao, async (repos) => {
    const obra = await repos.obras.buscar(id);
    if (!obra || obra.arquivadaEm) return undefined;
    const totais = await repos.lancamentos.totaisPorCategoria({ obraId: obra.id });
    const etapas = await repos.etapas.listar(obra.id);
    const fotos = (await repos.arquivos.listar(obra.id)).length;
    return { obra, resumo: resumirTotais(totais), etapas, fotos };
  });
  if (!achado) notFound();
  return achado;
}

/**
 * O que a barra da obra precisa, lido uma vez por visita no layout da obra
 * (issue 128): se a obra está só para consulta. Devolve null quando a obra não
 * é da empresa da sessão, não existe ou foi arquivada; aí a barra não aparece
 * e a tela mostra "Essa obra não está mais aqui".
 */
export async function carregarBarraDaObra(
  id: string,
): Promise<{ obraId: string; soConsulta: boolean } | null> {
  const sessao = await exigirSessao();
  const obra = await dados().naEmpresa(sessao, (repos) => repos.obras.buscar(id));
  if (!obra || obra.arquivadaEm) return null;
  return { obraId: obra.id, soConsulta: await obraEstaSoConsulta(obra.id) };
}
