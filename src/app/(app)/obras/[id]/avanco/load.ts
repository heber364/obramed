import 'server-only';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { requireSession } from '@/auth/require-session';
import type { Stage, ProgressChange, Project } from '@/domain/entities';
import { projectPercent, percentAtStartOfDay, dayVariation } from '@/domain/rules/stages';
import { dados } from '@/infra/data';
import { startOfDayInSaoPaulo } from '@/lib/dates';
import { planoDaTela, type PlanoDaTela } from '@/app/plans/load';

const idSchema = z.uuid();

/** Id que veio da URL: só segue se for um uuid. */
export function idDaUrl(texto: string | undefined): string | undefined {
  const r = idSchema.safeParse(texto);
  return r.success ? r.data : undefined;
}

export interface TelaDoAvanco {
  obra: Project;
  etapas: Stage[];
  /** null quando a obra não tem etapas (não medida). */
  percentual: number | null;
  /** A etapa da folha aberta (?etapa=). */
  aberta: Stage | undefined;
  /** A etapa que acabou de ser salva (?atualizada=). */
  atualizada: Stage | undefined;
  /** "Subiu de 62% hoje", só logo depois de salvar. */
  variacao: string | null;
  /** Criar etapas e mudar pesos é do Pro (#75). */
  plano: PlanoDaTela;
}

/** Tudo o que a tela de avanço mostra, numa transação só e da empresa da sessão. */
export async function carregarAvanco(
  obraId: string,
  abertaId: string | undefined,
  atualizadaId: string | undefined,
): Promise<TelaDoAvanco> {
  const sessao = await requireSession();
  const tela = await dados().forCompany(sessao, async (repos) => {
    const obra = await repos.projects.find(obraId);
    if (!obra || obra.archivedAt) return undefined;
    const etapas = await repos.stages.list(obra.id);
    const percentual = projectPercent(etapas);
    const atualizada = etapas.find((e) => e.id === atualizadaId);

    let variacao: string | null = null;
    if (atualizada) {
      const historicos = new Map<string, ProgressChange[]>();
      for (const etapa of etapas) historicos.set(etapa.id, await repos.stages.history(etapa.id));
      variacao = dayVariation(percentAtStartOfDay(etapas, historicos, startOfDayInSaoPaulo()), percentual);
    }

    return {
      obra,
      etapas,
      percentual,
      aberta: etapas.find((e) => e.id === abertaId),
      atualizada,
      variacao,
      plano: await planoDaTela(repos, obra.id),
    };
  });
  if (!tela) notFound();
  return tela;
}

export interface TelaDoHistorico {
  obra: Project;
  etapa: Stage;
  mudancas: ProgressChange[];
}

/** A etapa ativa da obra ativa e o histórico dela, do mais novo para o mais antigo. */
export async function carregarHistorico(obraId: string, etapaId: string): Promise<TelaDoHistorico> {
  const sessao = await requireSession();
  const tela = await dados().forCompany(sessao, async (repos) => {
    const obra = await repos.projects.find(obraId);
    if (!obra || obra.archivedAt) return undefined;
    const etapa = await repos.stages.find(etapaId);
    if (!etapa || etapa.projectId !== obra.id) return undefined;
    return { obra, etapa, mudancas: await repos.stages.history(etapa.id) };
  });
  if (!tela) notFound();
  return tela;
}
