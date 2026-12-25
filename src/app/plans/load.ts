import 'server-only';
import type { CompanyRepositories } from '@/domain/repositories';
import { companyPlan } from '@/domain/rules/projects';
import { photoLimitPerProject, canChangePlan, type Plan } from '@/domain/rules/plans';

/** O que as telas precisam do plano para uma obra (#75). */
export interface PlanoDaTela {
  plano: Plan;
  /** A obra está além do limite do Grátis: só consulta. */
  soConsulta: boolean;
  /** Fotos por obra no plano; `null` é sem limite. */
  limiteDeFotos: number | null;
  testeUsado: boolean;
  /** Só o dono assina, testa ou cancela (#76). Admin e membro veem o pedido ao dono. */
  podeAssinar: boolean;
}

/** Roda dentro de `naEmpresa`, na mesma transação da tela. */
export async function planoDaTela(
  repos: Pick<CompanyRepositories, 'projects' | 'subscription' | 'members'>,
  obraId?: string,
): Promise<PlanoDaTela> {
  const p = await companyPlan(repos);
  return {
    plano: p.plan,
    soConsulta: obraId !== undefined && p.readOnly.has(obraId),
    limiteDeFotos: photoLimitPerProject(p.plan),
    testeUsado: p.trialUsed,
    podeAssinar: canChangePlan(await repos.members.myRole()),
  };
}
