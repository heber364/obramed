import type { CompanyRepositories } from '../repositories';

// First steps (#77): the list shown at first login. Each step ticks itself
// when the action really happens, because the state comes from the company's own
// data: has a project, has a diary day, has a photo, has an owner link. There is
// no table or migration. Someone joining an existing project (admin or member)
// already sees step 1 done.

export const STEPS = ['obra', 'dia', 'foto', 'link'] as const;
export type Step = (typeof STEPS)[number];

export interface FirstSteps {
  done: Record<Step, boolean>;
  count: number;
  /** The first one missing, or null when all are done. */
  next: Step | null;
}

/**
 * Projects looked at for the day and the link. The list is for people just
 * starting: with more projects than this, it was already closed or is all done.
 */
export const PROJECTS_CHECKED = 10;

export function summarizeSteps(done: Record<Step, boolean>): FirstSteps {
  return {
    done: done,
    count: STEPS.filter((p) => done[p]).length,
    next: STEPS.find((p) => !done[p]) ?? null,
  };
}

/** Runs inside `forCompany`: it only sees the data of the session's company. */
export async function readFirstSteps(
  repos: Pick<CompanyRepositories, 'projects' | 'diary' | 'photos' | 'ownerLinks'>,
): Promise<FirstSteps> {
  const projects = (await repos.projects.list()).slice(0, PROJECTS_CHECKED);
  let day = false;
  let link = false;
  for (const project of projects) {
    if (!day) day = (await repos.diary.list(project.id, { limit: 1 })).length > 0;
    if (!link) link = (await repos.ownerLinks.current(project.id)) !== undefined;
    if (day && link) break;
  }
  const photo = projects.length > 0 && (await repos.photos.usedSpace()) > 0;
  return summarizeSteps({ obra: projects.length > 0, dia: day, foto: photo, link });
}
