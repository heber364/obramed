import type { Etapa, FiltroDeLancamentos, TotalPorEtapa } from '../entities';
import { labels } from '@/i18n/pt-BR/labels';
import type { RepositoriosDaEmpresa } from '../repositories';
import { planoVigente, temDespesaPorEtapa, type Plano } from './plans';

// Despesa ligada a uma etapa da obra (issue 105). Recurso só do Pro, conferido no
// servidor: o Grátis não grava nem muda etapa e não recebe a soma por etapa.
// Os vínculos já gravados ficam no banco quando a conta volta ao Grátis, e
// aparecem de novo se ela assinar outra vez.

/** O nome da linha das despesas sem etapa, no relatório e na escolha. */
export const SEM_ETAPA = labels.noStage;

/**
 * Ordem dos totais por etapa: ativas na ordem do Avanço, depois as arquivadas
 * (pela ordem que tinham e pelo nome) e "Sem etapa" sempre no fim.
 */
export function ordemDosTotaisPorEtapa(a: TotalPorEtapa, b: TotalPorEtapa): number {
  if ((a.etapaId === null) !== (b.etapaId === null)) return a.etapaId === null ? 1 : -1;
  if (a.arquivada !== b.arquivada) return a.arquivada ? 1 : -1;
  return (
    (a.ordem ?? 0) - (b.ordem ?? 0) ||
    (a.nome ?? '').localeCompare(b.nome ?? '', 'pt-BR') ||
    (a.etapaId ?? '').localeCompare(b.etapaId ?? '')
  );
}

export interface LinhaPorEtapa {
  /** null é a linha "Sem etapa". */
  etapaId: string | null;
  /** Nome atual da etapa, ou "Sem etapa". A tela acrescenta "(arquivada)". */
  nome: string;
  arquivada: boolean;
  quantidade: number;
  totalCentavos: number;
  /** Parte do total das despesas, em décimos de ponto percentual: 382 = 38,2%. */
  decimosDePercentual: number;
}

function decimos(parte: number, total: number): number {
  return total > 0 ? Math.round((parte * 1000) / total) : 0;
}

/**
 * As linhas do total por etapa (design da issue 105): todas as etapas ativas, na
 * ordem do Avanço, inclusive as com zero; as arquivadas só se tiveram despesa
 * no período; e "Sem etapa" sempre no fim. Nenhum dinheiro some: a soma das
 * linhas é o total das despesas.
 */
export function linhasPorEtapa(
  totais: readonly TotalPorEtapa[],
  etapasAtivas: readonly Pick<Etapa, 'id' | 'nome'>[],
): LinhaPorEtapa[] {
  const porId = new Map(totais.map((t) => [t.etapaId, t]));
  const total = totais.reduce((soma, t) => soma + t.totalCentavos, 0);
  const linha = (
    etapaId: string | null,
    nome: string,
    arquivada: boolean,
    t: TotalPorEtapa | undefined,
  ): LinhaPorEtapa => ({
    etapaId,
    nome,
    arquivada,
    quantidade: t?.quantidade ?? 0,
    totalCentavos: t?.totalCentavos ?? 0,
    decimosDePercentual: decimos(t?.totalCentavos ?? 0, total),
  });

  const ativas = etapasAtivas.map((e) => linha(e.id, e.nome, false, porId.get(e.id)));
  const ids = new Set(etapasAtivas.map((e) => e.id));
  // Etapas com despesa que não estão na lista de ativas: as arquivadas (e uma
  // que tenha sido arquivada entre as duas leituras). Já vêm na ordem certa.
  const outras = totais
    .filter((t) => t.etapaId !== null && !ids.has(t.etapaId))
    .map((t) => linha(t.etapaId, t.nome ?? SEM_ETAPA, true, t));
  return [...ativas, ...outras, linha(null, SEM_ETAPA, false, porId.get(null))];
}

/**
 * O total das despesas por etapa no período, dentro de `naEmpresa`. null no
 * Grátis: a soma por etapa é do Pro, e a regra vale aqui, não só na tela.
 */
export async function despesasPorEtapa(
  repos: RepositoriosDaEmpresa,
  filtro: Omit<FiltroDeLancamentos, 'tipo' | 'categoria'>,
  agora: Date,
): Promise<LinhaPorEtapa[] | null> {
  if (!temDespesaPorEtapa(planoVigente(await repos.assinatura.daEmpresa(), agora))) return null;
  const totais = await repos.lancamentos.totaisPorEtapa(filtro);
  const ativas = await repos.etapas.listar(filtro.obraId);
  return linhasPorEtapa(totais, ativas);
}

export interface EscolhaDaEtapa {
  plano: Plano;
  /** Etapas ativas da obra, na ordem do Avanço. A arquivada não aparece. */
  etapas: Etapa[];
  /**
   * A etapa que o campo mostra ao lançar: a da última despesa desta obra, se
   * ainda está ativa (null é "Sem etapa"). No Grátis, sempre null.
   */
  inicial: string | null;
}

/** O que o campo Etapa do formulário da despesa precisa, dentro de `naEmpresa`. */
export async function escolhaDaEtapa(
  repos: RepositoriosDaEmpresa,
  obraId: string,
  agora: Date,
): Promise<EscolhaDaEtapa> {
  const plano = planoVigente(await repos.assinatura.daEmpresa(), agora);
  const etapas = await repos.etapas.listar(obraId);
  const inicial = temDespesaPorEtapa(plano) ? await repos.lancamentos.etapaDaUltimaDespesa(obraId) : null;
  return { plano, etapas, inicial };
}
