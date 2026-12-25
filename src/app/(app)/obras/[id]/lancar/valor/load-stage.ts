import 'server-only';
import { requireSession } from '@/auth/require-session';
import type { Lancamento } from '@/domain/entities';
import { escolhaDaEtapa } from '@/domain/rules/expense-by-stage';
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
  atual?: Pick<Lancamento, 'etapaId' | 'etapaNome'>,
): Promise<PropsDoCampoDaEtapa> {
  const sessao = await requireSession();
  return dados().naEmpresa(sessao, async (repos): Promise<PropsDoCampoDaEtapa> => {
    const escolha = await escolhaDaEtapa(repos, obraId, new Date());
    if (escolha.plano !== 'pro') {
      const plano = await planoDaTela(repos, obraId);
      return {
        modo: 'gratis',
        nomeGuardado: atual?.etapaNome ?? null,
        testeUsado: plano.testeUsado,
        podeAssinar: plano.podeAssinar,
      };
    }
    const etapaAtual = atual ? atual.etapaId : escolha.inicial;
    if (escolha.etapas.length === 0 && etapaAtual === null) {
      return { modo: 'sem-etapas', avanco: `/obras/${obraId}/avanco` };
    }
    return {
      modo: 'pro',
      etapas: escolha.etapas.map((e) => ({ id: e.id, nome: e.nome })),
      inicial: etapaAtual,
      nomeInicial: atual?.etapaNome ?? null,
      daUltimaDespesa: !atual && escolha.inicial !== null,
    };
  });
}
