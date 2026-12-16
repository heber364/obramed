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

/** Qual empresa e qual usuário estão ativos numa operação. Vem sempre da sessão. */
export interface ContextoEmpresa {
  empresaId: string;
  usuarioId: string;
}
