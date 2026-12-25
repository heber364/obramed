import 'server-only';
import { notFound } from 'next/navigation';
import { requireSession } from '@/auth/require-session';
import type { Photo, Project } from '@/domain/entities';
import { data } from '@/infra/data';
import { planoDaTela, type PlanoDaTela } from '@/app/plans/load';
import type { ScreenPhoto } from './photo-helpers';

export function screenPhoto(a: Photo): ScreenPhoto {
  return {
    id: a.id,
    createdAt: a.createdAt.toISOString(),
    createdByName: a.createdByName,
    diaryDate: a.diaryDate,
  };
}

/** The active project, its photos and the plan, in a single transaction. Project outside the company: not found. */
export async function loadPhotos(
  projectId: string,
): Promise<{ project: Project; photos: ScreenPhoto[]; plan: PlanoDaTela }> {
  const session = await requireSession();
  const found = await data().forCompany(session, async (repos) => {
    const project = await repos.projects.find(projectId);
    if (!project || project.archivedAt) return undefined;
    return {
      project,
      photos: (await repos.photos.list(project.id)).map(screenPhoto),
      plan: await planoDaTela(repos, project.id),
    };
  });
  if (!found) notFound();
  return found;
}
