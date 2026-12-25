import 'server-only';
import { requireSession } from '@/auth/require-session';
import type { Entry } from '@/domain/entities';
import { stageChoice } from '@/domain/rules/expense-by-stage';
import { dados } from '@/infra/data';
import { planoDaTela } from '@/app/plans/load';
import type { PropsDoCampoDaEtapa } from './stage-field';

/**
 * O que o campo Etapa da despesa mostra (issue 105). Na edição, `atual` é a
 * despesa como está gravada. A regra de verdade é a do servidor ao salvar;
 * aqui é só o que a tela mostra.
 */
export async function carregarCampoDaEtapa(
  obraId: string,
  atual?: Pick<Entry, 'stageId' | 'stageName'>,
): Promise<PropsDoCampoDaEtapa> {
  const sessao = await requireSession();
  return dados().forCompany(sessao, async (repos): Promise<PropsDoCampoDaEtapa> => {
    const escolha = await stageChoice(repos, obraId, new Date());
    if (escolha.plan !== 'pro') {
      const plano = await planoDaTela(repos, obraId);
      return {
        modo: 'gratis',
        nomeGuardado: atual?.stageName ?? null,
        testeUsado: plano.testeUsado,
        podeAssinar: plano.podeAssinar,
      };
    }
    const etapaAtual = atual ? atual.stageId : escolha.initial;
    if (escolha.stages.length === 0 && etapaAtual === null) {
      return { modo: 'sem-etapas', avanco: `/obras/${obraId}/avanco` };
    }
    return {
      modo: 'pro',
      etapas: escolha.stages.map((e) => ({ id: e.id, nome: e.name })),
      inicial: etapaAtual,
      nomeInicial: atual?.stageName ?? null,
      daUltimaDespesa: !atual && escolha.initial !== null,
    };
  });
}
