import type {
  AlteracaoDeLancamento,
  Categoria,
  Lancamento,
  NovoLancamento,
  Obra,
  TipoDeLancamento,
  TotalPorCategoria,
} from '../entities';
import type { RepositoriosDaEmpresa } from '../repositories';
import { labels } from '@/i18n/pt-BR/labels';
import { planoVigente, temDespesaPorEtapa } from './plans';

// Regras das receitas e despesas (issue #12). O banco confere de novo as
// categorias e a faixa do valor (migração 0003); aqui fica o que a tela usa.

/** O teto do teclado da tela: R$ 9.999.999,99. */
export const VALOR_MAXIMO_CENTAVOS = 999_999_999;

export interface OpcaoDeCategoria {
  valor: Categoria;
  rotulo: string;
}

/** Na ordem dos botões da tela. */
export const CATEGORIAS: Record<TipoDeLancamento, readonly OpcaoDeCategoria[]> = {
  despesa: [
    { valor: 'material', rotulo: labels.category.material },
    { valor: 'mao_de_obra', rotulo: labels.category.labor },
    { valor: 'projeto_e_taxas', rotulo: labels.category.designAndFees },
    { valor: 'equipamento', rotulo: labels.category.equipment },
    { valor: 'outros', rotulo: labels.category.other },
  ],
  receita: [
    { valor: 'parcela_caixa', rotulo: labels.category.financingInstallment },
    { valor: 'recurso_proprio', rotulo: labels.category.ownFunds },
    { valor: 'outros', rotulo: labels.category.other },
  ],
};

export function ehTipoDeLancamento(texto: unknown): texto is TipoDeLancamento {
  return texto === 'despesa' || texto === 'receita';
}

export function ehCategoriaDoTipo(tipo: TipoDeLancamento, categoria: unknown): categoria is Categoria {
  return CATEGORIAS[tipo].some((c) => c.valor === categoria);
}

export function rotuloDaCategoria(tipo: TipoDeLancamento, categoria: Categoria): string {
  return CATEGORIAS[tipo].find((c) => c.valor === categoria)?.rotulo ?? labels.category.other;
}

export interface Resumo {
  entrouCentavos: number;
  saiuCentavos: number;
  /** Pode ser negativo. */
  saldoCentavos: number;
}

export function resumirTotais(totais: readonly TotalPorCategoria[]): Resumo {
  let entrou = 0;
  let saiu = 0;
  for (const t of totais) {
    if (t.tipo === 'receita') entrou += t.totalCentavos;
    else saiu += t.totalCentavos;
  }
  return { entrouCentavos: entrou, saiuCentavos: saiu, saldoCentavos: entrou - saiu };
}

export interface LinhaPorCategoria extends OpcaoDeCategoria {
  quantidade: number;
  totalCentavos: number;
}

/** Todas as categorias do tipo, na ordem da tela, com zero onde não houve lançamento. */
export function totaisDoTipo(
  totais: readonly TotalPorCategoria[],
  tipo: TipoDeLancamento,
): LinhaPorCategoria[] {
  return CATEGORIAS[tipo].map((c) => {
    const t = totais.find((x) => x.tipo === tipo && x.categoria === c.valor);
    return { ...c, quantidade: t?.quantidade ?? 0, totalCentavos: t?.totalCentavos ?? 0 };
  });
}

const obraAtiva = (obra: Obra | undefined): obra is Obra => obra !== undefined && obra.arquivadaEm === null;

export type ResultadoDoLancamento =
  | { ok: true; lancamento: Lancamento }
  /** Obra (ou lançamento) arquivada, de outra empresa ou que não existe: a mesma resposta. */
  | { ok: false; motivo: 'sem_obra' | 'sem_lancamento' }
  /** Ligar a despesa a uma etapa é do Pro (issue 105), mesmo mandando o formulário à mão. */
  | { ok: false; motivo: 'etapa_so_no_pro' }
  /** A etapa não é etapa ativa da obra, ou o lançamento é receita. */
  | { ok: false; motivo: 'etapa_invalida' };

async function temOPro(repos: RepositoriosDaEmpresa, agora: Date): Promise<boolean> {
  return temDespesaPorEtapa(planoVigente(await repos.assinatura.daEmpresa(), agora));
}

/** Etapa nova para a despesa: só ativa e da mesma obra. A arquivada não entra em despesa nova. */
async function etapaAtivaDaObra(repos: RepositoriosDaEmpresa, etapaId: string, obraId: string) {
  const etapa = await repos.etapas.buscar(etapaId);
  return etapa !== undefined && etapa.obraId === obraId;
}

/**
 * Lança só em obra ativa da empresa. Obra arquivada, de outra empresa ou que
 * não existe dão o mesmo 'sem_obra'. Com etapa, só no Pro, só em despesa e só
 * etapa ativa da mesma obra. Roda dentro de `naEmpresa`.
 */
export async function lancarNaObraAtiva(
  repos: RepositoriosDaEmpresa,
  novo: NovoLancamento,
  agora: Date = new Date(),
): Promise<ResultadoDoLancamento> {
  if (!obraAtiva(await repos.obras.buscar(novo.obraId))) return { ok: false, motivo: 'sem_obra' };
  const etapaId = novo.etapaId ?? null;
  if (etapaId !== null) {
    if (novo.tipo !== 'despesa') return { ok: false, motivo: 'etapa_invalida' };
    if (!(await temOPro(repos, agora))) return { ok: false, motivo: 'etapa_so_no_pro' };
    if (!(await etapaAtivaDaObra(repos, etapaId, novo.obraId)))
      return { ok: false, motivo: 'etapa_invalida' };
  }
  const lancamento = await repos.lancamentos.criar({ ...novo, etapaId });
  return lancamento ? { ok: true, lancamento } : { ok: false, motivo: 'sem_obra' };
}

/** O lançamento, se ele existe e a obra dele ainda está ativa. */
export async function lancamentoDeObraAtiva(
  repos: RepositoriosDaEmpresa,
  id: string,
): Promise<Lancamento | undefined> {
  const lancamento = await repos.lancamentos.buscar(id);
  if (!lancamento || !obraAtiva(await repos.obras.buscar(lancamento.obraId))) return undefined;
  return lancamento;
}

/**
 * Altera um lançamento de obra ativa. `etapaId` undefined mantém a etapa como
 * está, inclusive no Grátis e inclusive se ela foi arquivada: editar outro
 * campo nunca apaga o vínculo calado. Trocar ou tirar a etapa é do Pro.
 * Receita não tem etapa: virar receita tira a etapa. Roda dentro de `naEmpresa`.
 */
export async function alterarLancamentoDeObraAtiva(
  repos: RepositoriosDaEmpresa,
  id: string,
  alteracao: AlteracaoDeLancamento,
  agora: Date = new Date(),
): Promise<ResultadoDoLancamento> {
  const atual = await lancamentoDeObraAtiva(repos, id);
  if (!atual) return { ok: false, motivo: 'sem_lancamento' };
  const { etapaId: pedida, ...resto } = alteracao;
  const tipo = alteracao.tipo ?? atual.tipo;

  let etapaId: string | null | undefined;
  if (tipo === 'receita') {
    if (pedida !== undefined && pedida !== null) return { ok: false, motivo: 'etapa_invalida' };
    etapaId = atual.etapaId === null ? undefined : null;
  } else if (pedida !== undefined && pedida !== atual.etapaId) {
    if (!(await temOPro(repos, agora))) return { ok: false, motivo: 'etapa_so_no_pro' };
    if (pedida !== null && !(await etapaAtivaDaObra(repos, pedida, atual.obraId)))
      return { ok: false, motivo: 'etapa_invalida' };
    etapaId = pedida;
  }

  const alterado = await repos.lancamentos.alterar(id, {
    ...resto,
    ...(etapaId !== undefined && { etapaId }),
  });
  return alterado ? { ok: true, lancamento: alterado } : { ok: false, motivo: 'sem_lancamento' };
}
