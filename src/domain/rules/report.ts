import type { Lancamento, Obra, TotalPorCategoria } from '../entities';
import type { RepositoriosDaEmpresa } from '../repositories';
import { shiftMonth, isValidDate, formatDate, TIME_ZONE, monthBounds, monthOf, monthName } from '@/lib/dates';
import {
  resumirTotais,
  rotuloDaCategoria,
  totaisDoTipo,
  type LinhaPorCategoria,
  type Resumo,
} from './entries';
import { labels } from '@/i18n/pt-BR/labels';
import { despesasPorEtapa, SEM_ETAPA, type LinhaPorEtapa } from './expense-by-stage';

// Relatório financeiro do período (issue #12). Aqui ficam só o período e os
// números; o desenho do PDF fica junto da rota que o gera.

/** As opções da tela: este mês, o mês anterior, desde o início ou duas datas. */
export type EscolhaDePeriodo = 'mes' | 'mes-anterior' | 'inicio' | 'datas';

export interface PedidoDePeriodo {
  escolha: EscolhaDePeriodo;
  /** Só para "datas": AAAA-MM-DD, as duas inclusivas. */
  de?: string;
  ate?: string;
}

export interface Periodo {
  /** Sem `de` quer dizer sem limite no começo (obra sem data de início). */
  de?: string;
  ate: string;
  /** "Dezembro 2026", "Desde 02/09/2026" ou "01/12/2026 a 16/12/2026". */
  rotulo: string;
  /** Pedaço do nome do arquivo: "2026-12", "inicio" ou "2026-12-01-a-2026-12-16". */
  sufixoDoArquivo: string;
}

export type ErroDePeriodo = 'datas-invalidas' | 'datas-invertidas';

/**
 * Transforma a escolha da tela em datas. `hoje` comes from `todayInSaoPaulo()`.
 * "Desde o início" usa a data de início da obra; sem ela, pega tudo até hoje.
 */
export function resolverPeriodo(
  pedido: PedidoDePeriodo,
  hoje: string,
  obra: Pick<Obra, 'inicio'>,
): Periodo | { erro: ErroDePeriodo } {
  switch (pedido.escolha) {
    case 'mes':
    case 'mes-anterior': {
      const mes = pedido.escolha === 'mes' ? monthOf(hoje) : shiftMonth(monthOf(hoje), -1);
      return { ...monthBounds(mes), rotulo: monthName(mes), sufixoDoArquivo: mes };
    }
    case 'inicio': {
      const inicio = obra.inicio ?? undefined;
      return {
        de: inicio,
        ate: hoje,
        rotulo: inicio ? labels.period.since(formatDate(inicio)) : labels.period.sinceStart,
        sufixoDoArquivo: 'inicio',
      };
    }
    case 'datas': {
      const { de, ate } = pedido;
      if (!de || !ate || !isValidDate(de) || !isValidDate(ate)) return { erro: 'datas-invalidas' };
      if (de > ate) return { erro: 'datas-invertidas' };
      return {
        de,
        ate,
        rotulo: labels.period.range(formatDate(de), formatDate(ate)),
        sufixoDoArquivo: `${de}-a-${ate}`,
      };
    }
  }
}

export interface LinhaDoRelatorio extends LinhaPorCategoria {
  /** Parte do total do tipo, em décimos de ponto percentual: 382 = 38,2%. */
  decimosDePercentual: number;
}

export interface LancamentoDoRelatorio {
  /** "16/12/2026". */
  data: string;
  tipo: 'Despesa' | 'Receita';
  categoria: string;
  descricao: string;
  /**
   * Coluna Etapa, só no Pro (issue 105): o nome da etapa, "Sem etapa", ou "—" na
   * receita. null no Grátis, que não mostra a coluna.
   */
  etapa: string | null;
  lancadoPor: string;
  /** Negativo para despesa, positivo para receita. */
  valorComSinalCentavos: number;
}

export interface Relatorio {
  obra: string;
  periodo: string;
  /** "16/12/2026 às 21:40", no fuso de São Paulo. */
  geradoEm: string;
  resumo: Resumo;
  despesas: LinhaDoRelatorio[];
  totalDespesas: { quantidade: number; totalCentavos: number };
  receitas: LinhaDoRelatorio[];
  totalReceitas: { quantidade: number; totalCentavos: number };
  /** Seção "Investimento por etapa", só no Pro (issue 105). null no Grátis. */
  despesasPorEtapa: LinhaPorEtapa[] | null;
  /** Do mais antigo para o mais novo. */
  lancamentos: LancamentoDoRelatorio[];
}

const horaEmSaoPaulo = new Intl.DateTimeFormat('pt-BR', {
  timeZone: TIME_ZONE,
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** 2026-12-17T00:40Z → "16/12/2026 às 21:40". */
export function formatarGeradoEm(quando: Date): string {
  const p = Object.fromEntries(horaEmSaoPaulo.formatToParts(quando).map((x) => [x.type, x.value]));
  return `${p.day}/${p.month}/${p.year} às ${p.hour}:${p.minute}`;
}

/**
 * Parte de um total em décimos de ponto percentual, arredondando para o mais
 * próximo. Total zero dá zero (categoria sem lançamento aparece com 0%).
 */
export function decimosDePercentual(parte: number, total: number): number {
  return total > 0 ? Math.round((parte * 1000) / total) : 0;
}

function linhasDoTipo(totais: readonly TotalPorCategoria[], tipo: 'despesa' | 'receita') {
  const linhas = totaisDoTipo(totais, tipo);
  const total = linhas.reduce(
    (soma, l) => ({
      quantidade: soma.quantidade + l.quantidade,
      totalCentavos: soma.totalCentavos + l.totalCentavos,
    }),
    { quantidade: 0, totalCentavos: 0 },
  );
  return {
    linhas: linhas.map((l) => ({
      ...l,
      decimosDePercentual: decimosDePercentual(l.totalCentavos, total.totalCentavos),
    })),
    total,
  };
}

/** Junta o que o PDF mostra. `lancamentos` vem de `listar`, do mais novo para o mais antigo. */
export function montarRelatorio(entrada: {
  obra: Pick<Obra, 'nome'>;
  periodo: Pick<Periodo, 'rotulo'>;
  totais: readonly TotalPorCategoria[];
  lancamentos: readonly Lancamento[];
  geradoEm: Date;
  /** As linhas por etapa no Pro; null ou ausente no Grátis. */
  despesasPorEtapa?: LinhaPorEtapa[] | null;
}): Relatorio {
  const porEtapa = entrada.despesasPorEtapa ?? null;
  const despesas = linhasDoTipo(entrada.totais, 'despesa');
  const receitas = linhasDoTipo(entrada.totais, 'receita');
  return {
    obra: entrada.obra.nome,
    periodo: entrada.periodo.rotulo,
    geradoEm: formatarGeradoEm(entrada.geradoEm),
    resumo: resumirTotais(entrada.totais),
    despesas: despesas.linhas,
    totalDespesas: despesas.total,
    receitas: receitas.linhas,
    totalReceitas: receitas.total,
    despesasPorEtapa: porEtapa,
    lancamentos: [...entrada.lancamentos].reverse().map((l) => ({
      data: formatDate(l.data),
      tipo: l.tipo === 'despesa' ? 'Despesa' : 'Receita',
      categoria: rotuloDaCategoria(l.tipo, l.categoria),
      descricao: l.descricao ?? '',
      etapa: porEtapa === null ? null : l.tipo === 'receita' ? '—' : (l.etapaNome ?? SEM_ETAPA),
      lancadoPor: l.criadoPorNome ?? '',
      valorComSinalCentavos: l.tipo === 'despesa' ? -l.valorCentavos : l.valorCentavos,
    })),
  };
}

/**
 * Lê e monta o relatório de uma obra ativa da empresa. Roda dentro de
 * `naEmpresa`. Obra de outra empresa, arquivada ou que não existe dão
 * undefined; período impossível dá o erro.
 */
export async function relatorioDaObra(
  repos: RepositoriosDaEmpresa,
  obraId: string,
  pedido: PedidoDePeriodo,
  hoje: string,
  agora: Date,
): Promise<{ relatorio: Relatorio; periodo: Periodo } | { erro: ErroDePeriodo } | undefined> {
  const obra = await repos.obras.buscar(obraId);
  if (!obra || obra.arquivadaEm) return undefined;
  const periodo = resolverPeriodo(pedido, hoje, obra);
  if ('erro' in periodo) return periodo;
  const filtro = { obraId: obra.id, de: periodo.de, ate: periodo.ate };
  const totais = await repos.lancamentos.totaisPorCategoria(filtro);
  const lancamentos = await repos.lancamentos.listar(filtro);
  // O total por etapa é do Pro: no Grátis volta null e o PDF sai sem a seção.
  const porEtapa = await despesasPorEtapa(repos, filtro, agora);
  return {
    relatorio: montarRelatorio({
      obra,
      periodo,
      totais,
      lancamentos,
      geradoEm: agora,
      despesasPorEtapa: porEtapa,
    }),
    periodo,
  };
}

/** O card "Despesas de [mês]" da tela do relatório (issue 105). */
export interface ResumoDasDespesas {
  quantidade: number;
  totalCentavos: number;
  /** Aba "Por categoria", para todos os planos. */
  porCategoria: LinhaDoRelatorio[];
  /** Aba "Por etapa", só no Pro. null no Grátis: a soma por etapa não sai do servidor. */
  porEtapa: LinhaPorEtapa[] | null;
}

/**
 * Lê o resumo das despesas do período de uma obra ativa da empresa, dentro de
 * `naEmpresa`. Obra de outra empresa, arquivada ou que não existe dão
 * undefined; período impossível dá o erro.
 */
export async function resumoDasDespesas(
  repos: RepositoriosDaEmpresa,
  obraId: string,
  pedido: PedidoDePeriodo,
  hoje: string,
  agora: Date,
): Promise<ResumoDasDespesas | { erro: ErroDePeriodo } | undefined> {
  const obra = await repos.obras.buscar(obraId);
  if (!obra || obra.arquivadaEm) return undefined;
  const periodo = resolverPeriodo(pedido, hoje, obra);
  if ('erro' in periodo) return periodo;
  const filtro = { obraId: obra.id, de: periodo.de, ate: periodo.ate };
  const despesas = linhasDoTipo(await repos.lancamentos.totaisPorCategoria(filtro), 'despesa');
  return {
    quantidade: despesas.total.quantidade,
    totalCentavos: despesas.total.totalCentavos,
    porCategoria: despesas.linhas,
    porEtapa: await despesasPorEtapa(repos, filtro, agora),
  };
}
