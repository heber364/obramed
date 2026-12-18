import 'server-only';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { exigirSessao } from '@/auth/exigir-sessao';
import type { Etapa, MudancaDeAndamento, Obra } from '@/dominio/entidades';
import { percentualDaObra, percentualNoInicioDoDia, variacaoDoDia } from '@/dominio/regras/etapas';
import { dados } from '@/infra/dados';
import { inicioDoDiaEmSaoPaulo } from '@/lib/datas';
import { planoDaTela, type PlanoDaTela } from '@/app/planos/carregar';

const idSchema = z.uuid();

/** Id que veio da URL: só segue se for um uuid. */
export function idDaUrl(texto: string | undefined): string | undefined {
  const r = idSchema.safeParse(texto);
  return r.success ? r.data : undefined;
}

export interface TelaDoAvanco {
  obra: Obra;
  etapas: Etapa[];
  /** null quando a obra não tem etapas (não medida). */
  percentual: number | null;
  /** A etapa da folha aberta (?etapa=). */
  aberta: Etapa | undefined;
  /** A etapa que acabou de ser salva (?atualizada=). */
  atualizada: Etapa | undefined;
  /** "Subiu de 62% hoje", só logo depois de salvar. */
  variacao: string | null;
  /** Criar etapas e mudar pesos é do Pro (#75). */
  plano: PlanoDaTela;
}

/** Tudo o que a tela de avanço mostra, numa transação só e da empresa da sessão. */
export async function carregarAvanco(
  obraId: string,
  abertaId: string | undefined,
  atualizadaId: string | undefined,
): Promise<TelaDoAvanco> {
  const sessao = await exigirSessao();
  const tela = await dados().naEmpresa(sessao, async (repos) => {
    const obra = await repos.obras.buscar(obraId);
    if (!obra || obra.arquivadaEm) return undefined;
    const etapas = await repos.etapas.listar(obra.id);
    const percentual = percentualDaObra(etapas);
    const atualizada = etapas.find((e) => e.id === atualizadaId);

    let variacao: string | null = null;
    if (atualizada) {
      const historicos = new Map<string, MudancaDeAndamento[]>();
      for (const etapa of etapas) historicos.set(etapa.id, await repos.etapas.historico(etapa.id));
      variacao = variacaoDoDia(
        percentualNoInicioDoDia(etapas, historicos, inicioDoDiaEmSaoPaulo()),
        percentual,
      );
    }

    return {
      obra,
      etapas,
      percentual,
      aberta: etapas.find((e) => e.id === abertaId),
      atualizada,
      variacao,
      plano: await planoDaTela(repos, obra.id),
    };
  });
  if (!tela) notFound();
  return tela;
}

export interface TelaDoHistorico {
  obra: Obra;
  etapa: Etapa;
  mudancas: MudancaDeAndamento[];
}

/** A etapa ativa da obra ativa e o histórico dela, do mais novo para o mais antigo. */
export async function carregarHistorico(obraId: string, etapaId: string): Promise<TelaDoHistorico> {
  const sessao = await exigirSessao();
  const tela = await dados().naEmpresa(sessao, async (repos) => {
    const obra = await repos.obras.buscar(obraId);
    if (!obra || obra.arquivadaEm) return undefined;
    const etapa = await repos.etapas.buscar(etapaId);
    if (!etapa || etapa.obraId !== obra.id) return undefined;
    return { obra, etapa, mudancas: await repos.etapas.historico(etapa.id) };
  });
  if (!tela) notFound();
  return tela;
}
