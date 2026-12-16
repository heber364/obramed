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
  criadoEm: Date;
}

/** Qual empresa e qual usuário estão ativos numa operação. Vem sempre da sessão. */
export interface ContextoEmpresa {
  empresaId: string;
  usuarioId: string;
}
