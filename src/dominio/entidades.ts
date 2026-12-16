// Entidades do domínio: o formato dos dados como o app entende, sem nenhuma
// referência a banco, SQL ou biblioteca. É isto que as features usam.

export type Papel = 'dono' | 'admin' | 'membro';

export interface Usuario {
  id: string;
  email: string;
  nome: string;
  senhaHash: string;
}

export interface Sessao {
  idHash: string;
  usuarioId: string;
  empresaId: string;
  expiraEm: Date;
}

export interface Obra {
  id: string;
  empresaId: string;
  nome: string;
  endereco: string | null;
  /** Data civil de início, no formato AAAA-MM-DD (sem fuso). */
  inicio: string | null;
  /** Dinheiro sempre em centavos, inteiro. */
  valorPrevistoCentavos: number | null;
  criadaPor: string | null;
  /** Nome de quem criou, para a tela de dados da obra. */
  criadaPorNome: string | null;
  criadoEm: Date;
  /** Preenchida quando a obra é arquivada; obra arquivada sai da tela inicial. */
  arquivadaEm: Date | null;
}

export interface NovaObra {
  nome: string;
  endereco?: string | null;
  inicio?: string | null;
  valorPrevistoCentavos?: number | null;
}

export type AlteracaoDeObra = Partial<NovaObra>;

export type TipoDeLancamento = 'despesa' | 'receita';

export type CategoriaDeDespesa = 'material' | 'mao_de_obra' | 'projeto_e_taxas' | 'equipamento' | 'outros';
export type CategoriaDeReceita = 'parcela_caixa' | 'recurso_proprio' | 'outros';
export type Categoria = CategoriaDeDespesa | CategoriaDeReceita;

export interface Lancamento {
  id: string;
  empresaId: string;
  obraId: string;
  tipo: TipoDeLancamento;
  categoria: Categoria;
  /** Sempre maior que zero; o tipo diz se entrou ou saiu. */
  valorCentavos: number;
  /** Data civil, AAAA-MM-DD. */
  data: string;
  descricao: string | null;
  criadoPor: string | null;
  criadoPorNome: string | null;
  criadoEm: Date;
  alteradoPor: string | null;
  alteradoPorNome: string | null;
  alteradoEm: Date | null;
}

export interface NovoLancamento {
  obraId: string;
  tipo: TipoDeLancamento;
  categoria: Categoria;
  valorCentavos: number;
  data: string;
  descricao?: string | null;
}

export type AlteracaoDeLancamento = Partial<Omit<NovoLancamento, 'obraId'>>;

export interface FiltroDeLancamentos {
  obraId: string;
  /** Datas AAAA-MM-DD, as duas inclusivas. */
  de?: string;
  ate?: string;
  tipo?: TipoDeLancamento;
  /** "outros" existe nos dois tipos: use junto com tipo para não misturar. */
  categoria?: Categoria;
}

export interface TotalPorCategoria {
  tipo: TipoDeLancamento;
  categoria: Categoria;
  quantidade: number;
  totalCentavos: number;
}

/** Qual empresa e qual usuário estão ativos numa operação. Vem sempre da sessão. */
export interface ContextoEmpresa {
  empresaId: string;
  usuarioId: string;
}
