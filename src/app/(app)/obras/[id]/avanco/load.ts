import 'server-only';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { requireSession } from '@/auth/require-session';
import type { Stage, ProgressChange, Project } from '@/domain/entities';
import { projectPercent, percentAtStartOfDay, dayVariation } from '@/domain/rules/stages';
import { data } from '@/infra/data';
import { startOfDayInSaoPaulo } from '@/lib/dates';
import { planoDaTela, type PlanoDaTela } from '@/app/plans/load';

const idSchema = z.uuid();

/** Id from the URL: only used if it is a uuid. */
export function urlId(text: string | undefined): string | undefined {
  const r = idSchema.safeParse(text);
  return r.success ? r.data : undefined;
}

export interface ProgressScreen {
  project: Project;
  stages: Stage[];
  /** null when the project has no stages (not measured). */
  percent: number | null;
  /** The stage of the open sheet (?etapa=). */
  open: Stage | undefined;
  /** The stage that was just saved (?atualizada=). */
  updated: Stage | undefined;
  /** "Subiu de 62% hoje", only right after saving. */
  variation: string | null;
  /** Creating stages and changing weights is Pro (#75). */
  plan: PlanoDaTela;
}

/** Everything the progress screen shows, in a single transaction and of the session's company. */
export async function loadProgress(
  projectId: string,
  openId: string | undefined,
  updatedId: string | undefined,
): Promise<ProgressScreen> {
  const session = await requireSession();
  const screen = await data().forCompany(session, async (repos) => {
    const project = await repos.projects.find(projectId);
    if (!project || project.archivedAt) return undefined;
    const stages = await repos.stages.list(project.id);
    const percent = projectPercent(stages);
    const updated = stages.find((e) => e.id === updatedId);

    let variation: string | null = null;
    if (updated) {
      const histories = new Map<string, ProgressChange[]>();
      for (const stage of stages) histories.set(stage.id, await repos.stages.history(stage.id));
      variation = dayVariation(percentAtStartOfDay(stages, histories, startOfDayInSaoPaulo()), percent);
    }

    return {
      project,
      stages,
      percent,
      open: stages.find((e) => e.id === openId),
      updated,
      variation,
      plan: await planoDaTela(repos, project.id),
    };
  });
  if (!screen) notFound();
  return screen;
}

export interface HistoryScreen {
  project: Project;
  stage: Stage;
  changes: ProgressChange[];
}

/** The active stage of the active project and its history, newest first. */
export async function loadHistory(projectId: string, stageId: string): Promise<HistoryScreen> {
  const session = await requireSession();
  const screen = await data().forCompany(session, async (repos) => {
    const project = await repos.projects.find(projectId);
    if (!project || project.archivedAt) return undefined;
    const stage = await repos.stages.find(stageId);
    if (!stage || stage.projectId !== project.id) return undefined;
    return { project, stage, changes: await repos.stages.history(stage.id) };
  });
  if (!screen) notFound();
  return screen;
}
