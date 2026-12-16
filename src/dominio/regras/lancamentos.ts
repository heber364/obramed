import type {
  Categoria,
  Lancamento,
  NovoLancamento,
  Obra,
  TipoDeLancamento,
  TotalPorCategoria,
} from '../entidades';
import type { RepositoriosDaEmpresa } from '../repositorios';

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
    { valor: 'material', rotulo: 'Material' },
    { valor: 'mao_de_obra', rotulo: 'Mão de obra' },
    { valor: 'projeto_e_taxas', rotulo: 'Projeto e taxas' },
    { valor: 'equipamento', rotulo: 'Equipamento' },
    { valor: 'outros', rotulo: 'Outros' },
  ],
  receita: [
    { valor: 'parcela_caixa', rotulo: 'Parcela da Caixa' },
    { valor: 'recurso_proprio', rotulo: 'Recurso próprio' },
    { valor: 'outros', rotulo: 'Outros' },
  ],
};

export function ehTipoDeLancamento(texto: unknown): texto is TipoDeLancamento {
  return texto === 'despesa' || texto === 'receita';
}

export function ehCategoriaDoTipo(tipo: TipoDeLancamento, categoria: unknown): categoria is Categoria {
  return CATEGORIAS[tipo].some((c) => c.valor === categoria);
}

export function rotuloDaCategoria(tipo: TipoDeLancamento, categoria: Categoria): string {
  return CATEGORIAS[tipo].find((c) => c.valor === categoria)?.rotulo ?? 'Outros';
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

/**
 * Lança só em obra ativa da empresa. Obra arquivada, de outra empresa ou que
 * não existe dão o mesmo undefined. Roda dentro de `naEmpresa`.
 */
export async function lancarNaObraAtiva(
  repos: RepositoriosDaEmpresa,
  novo: NovoLancamento,
): Promise<Lancamento | undefined> {
  if (!obraAtiva(await repos.obras.buscar(novo.obraId))) return undefined;
  return repos.lancamentos.criar(novo);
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
