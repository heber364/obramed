import 'server-only';
import { notFound } from 'next/navigation';
import { requireSession } from '@/auth/require-session';
import type { Stage, Project } from '@/domain/entities';
import { summarizeTotals, type Summary } from '@/domain/rules/entries';
import { data } from '@/infra/data';
import { obraEstaSoConsulta } from '@/app/plans/read-only';

/**
 * Active project of the session's company, or the screen "Essa obra não está mais aqui".
 * Id of another company, invalid id and archived project give the same answer: the
 * screen does not reveal that the project exists.
 */
export async function findActiveProject(id: string): Promise<Project> {
  const session = await requireSession();
  const project = await data().forCompany(session, (repos) => repos.projects.find(id));
  if (!project || project.archivedAt) notFound();
  return project;
}

/**
 * The active project, what came in, went out and is left since the start, the progress
 * stages and how many photos it has, in a single transaction.
 */
export async function findActiveProjectWithSummary(
  id: string,
): Promise<{ project: Project; summary: Summary; stages: Stage[]; photos: number }> {
  const session = await requireSession();
  const found = await data().forCompany(session, async (repos) => {
    const project = await repos.projects.find(id);
    if (!project || project.archivedAt) return undefined;
    const totals = await repos.entries.totalsByCategory({ projectId: project.id });
    const stages = await repos.stages.list(project.id);
    const photos = (await repos.photos.list(project.id)).length;
    return { project, summary: summarizeTotals(totals), stages, photos };
  });
  if (!found) notFound();
  return found;
}

/**
 * What the project bar needs, read once per visit in the project layout
 * (issue 128): whether the project is read-only. Returns null when the project
 * is not of the session's company, does not exist or was archived; then the bar does not appear
 * and the screen shows "Essa obra não está mais aqui".
 */
export async function loadProjectBar(id: string): Promise<{ projectId: string; readOnly: boolean } | null> {
  const session = await requireSession();
  const project = await data().forCompany(session, (repos) => repos.projects.find(id));
  if (!project || project.archivedAt) return null;
  return { projectId: project.id, readOnly: await obraEstaSoConsulta(project.id) };
}
