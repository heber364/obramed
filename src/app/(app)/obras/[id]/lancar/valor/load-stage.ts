import 'server-only';
import { requireSession } from '@/auth/require-session';
import type { Entry } from '@/domain/entities';
import { stageChoice } from '@/domain/rules/expense-by-stage';
import { data } from '@/infra/data';
import { planoDaTela } from '@/app/plans/load';
import type { StageFieldProps } from './stage-field';

/**
 * What the expense's Stage field shows (issue 105). On edit, `current` is the
 * expense as saved. The real rule is the server's on save;
 * here it is only what the screen shows.
 */
export async function loadStageField(
  projectId: string,
  current?: Pick<Entry, 'stageId' | 'stageName'>,
): Promise<StageFieldProps> {
  const session = await requireSession();
  return data().forCompany(session, async (repos): Promise<StageFieldProps> => {
    const choice = await stageChoice(repos, projectId, new Date());
    if (choice.plan !== 'pro') {
      const plan = await planoDaTela(repos, projectId);
      return {
        mode: 'gratis',
        savedName: current?.stageName ?? null,
        trialUsed: plan.testeUsado,
        canSubscribe: plan.podeAssinar,
      };
    }
    const currentStage = current ? current.stageId : choice.initial;
    if (choice.stages.length === 0 && currentStage === null) {
      return { mode: 'sem-etapas', progress: `/obras/${projectId}/avanco` };
    }
    return {
      mode: 'pro',
      stages: choice.stages.map((e) => ({ id: e.id, name: e.name })),
      initial: currentStage,
      initialName: current?.stageName ?? null,
      lastExpenseStage: !current && choice.initial !== null,
    };
  });
}
