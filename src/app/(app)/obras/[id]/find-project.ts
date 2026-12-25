import 'server-only';
import { notFound } from 'next/navigation';
import { requireSession } from '@/auth/require-session';
import type { Stage, Project } from '@/domain/entities';
import { summarizeTotals, type Summary } from '@/domain/rules/entries';
import { dados } from '@/infra/data';
import { obraEstaSoConsulta } from '@/app/plans/read-only';

/**
 * Obra ativa da empresa da sessão, ou a tela "Essa obra não está mais aqui".
 * Id de outra empresa, id inválido e obra arquivada dão a mesma resposta: a
 * tela não revela que a obra existe.
 */
export async function buscarObraAtiva(id: string): Promise<Project> {
  const sessao = await requireSession();
  const obra = await dados().forCompany(sessao, (repos) => repos.projects.find(id));
  if (!obra || obra.archivedAt) notFound();
  return obra;
}

/**
 * A obra ativa, o que entrou, saiu e sobrou desde o começo, as etapas do
 * avanço e quantas fotos tem, numa transação só.
 */
export async function buscarObraAtivaComResumo(
  id: string,
): Promise<{ obra: Project; resumo: Summary; etapas: Stage[]; fotos: number }> {
  const sessao = await requireSession();
  const achado = await dados().forCompany(sessao, async (repos) => {
    const obra = await repos.projects.find(id);
    if (!obra || obra.archivedAt) return undefined;
    const totais = await repos.entries.totalsByCategory({ projectId: obra.id });
    const etapas = await repos.stages.list(obra.id);
    const fotos = (await repos.photos.list(obra.id)).length;
    return { obra, resumo: summarizeTotals(totais), etapas, fotos };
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
  const sessao = await requireSession();
  const obra = await dados().forCompany(sessao, (repos) => repos.projects.find(id));
  if (!obra || obra.archivedAt) return null;
  return { obraId: obra.id, soConsulta: await obraEstaSoConsulta(obra.id) };
}
