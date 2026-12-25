import 'server-only';
import type { CompanyRepositories } from '@/domain/repositories';
import { companyPlan } from '@/domain/rules/projects';
import { photoLimitPerProject, canChangePlan, type Plan } from '@/domain/rules/plans';

/** What the screens need from the plan for a project (issue 75). */
export interface ScreenPlan {
  plan: Plan;
  /** The project is beyond the Free limit: view only. */
  readOnly: boolean;
  /** Photos per project in the plan; `null` means no limit. */
  photoLimit: number | null;
  trialUsed: boolean;
  /** Só o dono assina, testa ou cancela (#76). Admin e membro veem o pedido ao dono. */
  canSubscribe: boolean;
}

/** Runs inside `forCompany`, in the same transaction as the screen. */
export async function screenPlan(
  repos: Pick<CompanyRepositories, 'projects' | 'subscription' | 'members'>,
  projectId?: string,
): Promise<ScreenPlan> {
  const p = await companyPlan(repos);
  return {
    plan: p.plan,
    readOnly: projectId !== undefined && p.readOnly.has(projectId),
    photoLimit: photoLimitPerProject(p.plan),
    trialUsed: p.trialUsed,
    canSubscribe: canChangePlan(await repos.members.myRole()),
  };
}
