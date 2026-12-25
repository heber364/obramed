import type { ColumnType, Generated } from 'kysely';

// Table types for Kysely. Keep in sync with db/migrations.
type Timestamp = ColumnType<Date, Date | string | undefined, Date | string>;

export interface UsersTable {
  id: Generated<string>;
  email: string;
  nome: string;
  senha_hash: string;
  email_verificado_em: Date | null;
  criado_em: Generated<Date>;
}

export interface SessionsTable {
  id_hash: string;
  usuario_id: string;
  empresa_id: string;
  expira_em: Timestamp;
  criado_em: Generated<Date>;
}

export interface LoginAttemptsTable {
  id: Generated<string>;
  chave: string;
  criado_em: Generated<Date>;
}

export interface EmailCodesTable {
  id: string;
  usuario_id: string;
  finalidade: 'confirmar_email' | 'redefinir_senha';
  codigo_hash: string;
  expira_em: Date;
  tentativas: Generated<number>;
  usado_em: Date | null;
  criado_em: Generated<Date>;
}

export interface CompaniesTable {
  id: Generated<string>;
  nome: string;
  criado_em: Generated<Date>;
}

export interface MembersTable {
  empresa_id: string;
  usuario_id: string;
  papel: 'dono' | 'admin' | 'membro';
  criado_em: Generated<Date>;
}

export interface ProjectsTable {
  id: Generated<string>;
  // Filled by the database with empresa_atual(); RLS rejects any other value.
  empresa_id: Generated<string>;
  nome: string;
  endereco: ColumnType<string | null, string | null | undefined, string | null>;
  // date: read with to_char(...) as YYYY-MM-DD, to avoid time zone shifts.
  inicio: ColumnType<Date | null, string | null | undefined, string | null>;
  // bigint arrives from pg as text; the adapter converts it to number.
  valor_previsto_centavos: ColumnType<string | null, number | null | undefined, number | null>;
  // Filled by the database with usuario_atual().
  criada_por: ColumnType<string | null, never, never>;
  criado_em: Generated<Date>;
  arquivada_em: ColumnType<Date | null, never, Date>;
}

export interface EntriesTable {
  id: Generated<string>;
  // Filled by the database with empresa_atual(); RLS rejects any other value.
  empresa_id: Generated<string>;
  obra_id: string;
  tipo: 'despesa' | 'receita';
  categoria: string;
  // bigint arrives from pg as text; the adapter converts it to number.
  valor_centavos: ColumnType<string, number, number>;
  // date: read with to_char(...) as YYYY-MM-DD, to avoid time zone shifts.
  data: ColumnType<Date, string, string>;
  descricao: ColumnType<string | null, string | null | undefined, string | null>;
  // Issue 105: the expense's stage (expenses only; null = "Sem etapa"). The composite key
  // (empresa_id, obra_id, etapa_id) ties the stage to the same project and company.
  etapa_id: ColumnType<string | null, string | null | undefined, string | null>;
  // Filled by the database with usuario_atual().
  criado_por: ColumnType<string | null, never, never>;
  criado_em: Generated<Date>;
  alterado_por: ColumnType<string | null, never, string | null>;
  alterado_em: ColumnType<Date | null, never, Date>;
  excluido_por: ColumnType<string | null, never, string | null>;
  excluido_em: ColumnType<Date | null, never, Date>;
}

export interface StagesTable {
  id: Generated<string>;
  // Filled by the database with empresa_atual(); RLS rejects any other value.
  empresa_id: Generated<string>;
  obra_id: string;
  nome: string;
  ordem: number;
  peso: number;
  percentual_concluido: Generated<number>;
  // Filled by the database with usuario_atual().
  criado_por: ColumnType<string | null, never, never>;
  criado_em: Generated<Date>;
  alterado_por: ColumnType<string | null, never, string | null>;
  alterado_em: ColumnType<Date | null, never, Date>;
  arquivada_por: ColumnType<string | null, never, string | null>;
  arquivada_em: ColumnType<Date | null, never, Date>;
}

export interface StageHistoryTable {
  id: Generated<string>;
  empresa_id: Generated<string>;
  etapa_id: string;
  de: number;
  para: number;
  criado_por: ColumnType<string | null, never, never>;
  criado_em: Generated<Date>;
}

export interface DiaryEntriesTable {
  id: Generated<string>;
  // Filled by the database with empresa_atual(); RLS rejects any other value.
  empresa_id: Generated<string>;
  obra_id: string;
  // date: read with to_char(...) as YYYY-MM-DD, to avoid time zone shifts.
  data: ColumnType<Date, string, string>;
  clima: 'sol' | 'nublado' | 'chuva' | 'chuva_forte';
  equipe: number;
  servicos: string;
  // Filled by the database with usuario_atual().
  criado_por: ColumnType<string | null, never, never>;
  criado_em: Generated<Date>;
  alterado_por: ColumnType<string | null, never, string | null>;
  alterado_em: ColumnType<Date | null, never, Date>;
}

export interface CrewMembersTable {
  id: Generated<string>;
  // Filled by the database with empresa_atual(); RLS rejects any other value.
  empresa_id: Generated<string>;
  nome: string;
  funcao: string;
  criado_em: Generated<Date>;
  arquivada_em: ColumnType<Date | null, never, Date | null>;
}

export interface AttendanceTable {
  // Filled by the database with empresa_atual(); RLS rejects any other value.
  empresa_id: Generated<string>;
  registro_id: string;
  pessoa_id: string;
  funcao: string;
}

export interface FilesTable {
  id: Generated<string>;
  // Filled by the database with empresa_atual(); RLS rejects any other value.
  empresa_id: Generated<string>;
  obra_id: ColumnType<string, string, never>;
  chave: ColumnType<string, string, never>;
  chave_miniatura: ColumnType<string, string, never>;
  tipo: ColumnType<
    'image/jpeg' | 'image/png' | 'image/webp',
    'image/jpeg' | 'image/png' | 'image/webp',
    never
  >;
  tipo_miniatura: ColumnType<
    'image/jpeg' | 'image/png' | 'image/webp',
    'image/jpeg' | 'image/png' | 'image/webp',
    never
  >;
  tamanho: ColumnType<number, number, never>;
  tamanho_miniatura: ColumnType<number, number, never>;
  largura: ColumnType<number, number, never>;
  altura: ColumnType<number, number, never>;
  // Filled by the database with usuario_atual().
  criado_por: ColumnType<string | null, never, never>;
  criado_em: Generated<Date>;
  // The only columns the app can change (per-column grant).
  excluido_por: ColumnType<string | null, never, string | null>;
  excluido_em: ColumnType<Date | null, never, Date>;
  // date: read with to_char(...) as YYYY-MM-DD, to avoid time zone shifts.
  // The app can also change it (move the photo to another day, #72).
  data_do_diario: ColumnType<Date, string | undefined, string>;
}

export interface OwnerLinksTable {
  id: Generated<string>;
  // Filled by the database with empresa_atual(); RLS rejects any other value.
  empresa_id: Generated<string>;
  obra_id: ColumnType<string, string, never>;
  // sha256 of the token (32 bytes). The token itself is never stored.
  token_hash: ColumnType<Buffer, Buffer, never>;
  vale_ate: ColumnType<Date, Date, never>;
  // Filled by the database with usuario_atual().
  criado_por: ColumnType<string | null, never, never>;
  criado_em: Generated<Date>;
  // The only columns the app can change (per-column grant).
  revogado_por: ColumnType<string | null, never, string | null>;
  revogado_em: ColumnType<Date | null, never, Date>;
}

// The app only reads the subscription (select). Billing (#79) changes it, with the
// obramed_cobranca role; the row is created in the database together with the company.
export interface SubscriptionsTable {
  empresa_id: ColumnType<string, never, never>;
  plano: ColumnType<'free' | 'pro', never, never>;
  situacao: ColumnType<'teste' | 'ativa' | 'atrasada' | 'cancelada', never, never>;
  teste_ate: ColumnType<Date | null, never, never>;
  pago_ate: ColumnType<Date | null, never, never>;
  gateway: ColumnType<string | null, never, never>;
  gateway_cliente_id: ColumnType<string | null, never, never>;
  gateway_assinatura_id: ColumnType<string | null, never, never>;
  atualizado_em: ColumnType<Date, never, never>;
  // Migration 0011 (#79). The app only reads; database functions write.
  ciclo: ColumnType<'mensal' | 'anual' | null, never, never>;
  forma_de_pagamento: ColumnType<'cartao' | 'pix' | null, never, never>;
  final_do_cartao: ColumnType<string | null, never, never>;
  proxima_cobranca: ColumnType<Date | null, never, never>;
  cobranca_pendente_id: ColumnType<string | null, never, never>;
  gateway_checkout_id: ColumnType<string | null, never, never>;
}

export interface ObramedDatabase {
  usuarios: UsersTable;
  sessoes: SessionsTable;
  tentativas_login: LoginAttemptsTable;
  codigos_de_email: EmailCodesTable;
  empresas: CompaniesTable;
  membros: MembersTable;
  obras: ProjectsTable;
  lancamentos: EntriesTable;
  etapas: StagesTable;
  etapas_historico: StageHistoryTable;
  diario_registros: DiaryEntriesTable;
  equipe_pessoas: CrewMembersTable;
  diario_presencas: AttendanceTable;
  arquivos: FilesTable;
  links_do_dono: OwnerLinksTable;
  assinaturas: SubscriptionsTable;
}
