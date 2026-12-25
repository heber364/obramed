import type { NewProject, Project } from '../entities';
import type { CompanyRepositories } from '../repositories';
import { projectLimit, readOnlyProjects, currentPlan, type Plan } from './plans';

// Business rules for projects. The active project limit comes from the plan
// (src/domain/rules/plans.ts). The database checks again, with a lock
// (migration 0010), so two simultaneous requests do not exceed the limit.

/** Can one more project be created with `activeCount` non-archived projects? */
export function canCreateProject(activeCount: number, plan: Plan): boolean {
  const limit = projectLimit(plan);
  return limit === null || activeCount < limit;
}

export type CreationResult =
  | { ok: true; project: Project }
  | { ok: false; reason: 'limite_do_plano'; activeProject: Pick<Project, 'id' | 'name'> | undefined };

/**
 * Creates the project if the plan still allows it. Runs inside `forCompany`, so
 * the count and the write belong to the same company and the same transaction.
 * If another request created a project between the count and the write, the
 * database refuses and `forCompany` throws PlanLimit: callers treat that as the
 * limit too.
 */
export async function createProjectWithinLimit(
  repos: Pick<CompanyRepositories, 'projects' | 'subscription'>,
  created: NewProject,
  now: Date = new Date(),
): Promise<CreationResult> {
  const plan = currentPlan(await repos.subscription.forCompany(), now);
  if (!canCreateProject(await repos.projects.countActive(), plan)) {
    const [firstActive] = await repos.projects.listActive();
    return {
      ok: false,
      reason: 'limite_do_plano',
      activeProject: firstActive && { id: firstActive.id, name: firstActive.name },
    };
  }
  return { ok: true, project: await repos.projects.create(created) };
}

export interface CompanyPlan {
  plan: Plan;
  /** Active projects the plan allows; `null` means no limit. */
  projectLimit: number | null;
  /** Active projects beyond the limit: read-only, until subscribing or archiving another. */
  readOnly: Set<string>;
  /** The company already had the Pro trial: the invitation offers subscribing, not trying. */
  trialUsed: boolean;
}

/** The plan in force now and which projects are read-only, for the screens. */
export async function companyPlan(
  repos: Pick<CompanyRepositories, 'projects' | 'subscription'>,
  now: Date = new Date(),
): Promise<CompanyPlan> {
  const subscription = await repos.subscription.forCompany();
  const plan = currentPlan(subscription, now);
  const limit = projectLimit(plan);
  const readOnly =
    limit === null ? new Set<string>() : readOnlyProjects(await repos.projects.listActive(), limit);
  return {
    plan: plan,
    projectLimit: limit,
    readOnly: readOnly,
    trialUsed: subscription.trialEndsAt !== null,
  };
}
