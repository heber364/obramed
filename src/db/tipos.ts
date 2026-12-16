import type { ColumnType, Generated } from 'kysely';

// Tipos das tabelas para o Kysely. Mantenha em sincronia com db/migracoes.
type Data = ColumnType<Date, Date | string | undefined, Date | string>;

export interface TabelaUsuarios {
  id: Generated<string>;
  email: string;
  nome: string;
  senha_hash: string;
  criado_em: Generated<Date>;
}

export interface TabelaSessoes {
  id_hash: string;
  usuario_id: string;
  empresa_id: string;
  expira_em: Data;
  criado_em: Generated<Date>;
}

export interface TabelaTentativasLogin {
  id: Generated<string>;
  chave: string;
  criado_em: Generated<Date>;
}

export interface TabelaEmpresas {
  id: Generated<string>;
  nome: string;
  criado_em: Generated<Date>;
}

export interface TabelaMembros {
  empresa_id: string;
  usuario_id: string;
  papel: 'dono' | 'admin' | 'membro';
  criado_em: Generated<Date>;
}

export interface TabelaObras {
  id: Generated<string>;
  // Preenchida pelo banco com empresa_atual(); o RLS rejeita outro valor.
  empresa_id: Generated<string>;
  nome: string;
  criado_em: Generated<Date>;
}

export interface BancoObramed {
  usuarios: TabelaUsuarios;
  sessoes: TabelaSessoes;
  tentativas_login: TabelaTentativasLogin;
  empresas: TabelaEmpresas;
  membros: TabelaMembros;
  obras: TabelaObras;
}
