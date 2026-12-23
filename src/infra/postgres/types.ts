import type { ColumnType, Generated } from 'kysely';

// Tipos das tabelas para o Kysely. Mantenha em sincronia com db/migrations.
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
  endereco: ColumnType<string | null, string | null | undefined, string | null>;
  // date: lida com to_char(...) como AAAA-MM-DD, para não passar por fuso.
  inicio: ColumnType<Date | null, string | null | undefined, string | null>;
  // bigint chega do pg como texto; o adaptador converte para number.
  valor_previsto_centavos: ColumnType<string | null, number | null | undefined, number | null>;
  // Preenchida pelo banco com usuario_atual().
  criada_por: ColumnType<string | null, never, never>;
  criado_em: Generated<Date>;
  arquivada_em: ColumnType<Date | null, never, Date>;
}

export interface TabelaLancamentos {
  id: Generated<string>;
  // Preenchida pelo banco com empresa_atual(); o RLS rejeita outro valor.
  empresa_id: Generated<string>;
  obra_id: string;
  tipo: 'despesa' | 'receita';
  categoria: string;
  // bigint chega do pg como texto; o adaptador converte para number.
  valor_centavos: ColumnType<string, number, number>;
  // date: lida com to_char(...) como AAAA-MM-DD, para não passar por fuso.
  data: ColumnType<Date, string, string>;
  descricao: ColumnType<string | null, string | null | undefined, string | null>;
  // Issue 105: etapa da despesa (só despesa; null = "Sem etapa"). A chave composta
  // (empresa_id, obra_id, etapa_id) amarra a etapa à mesma obra e empresa.
  etapa_id: ColumnType<string | null, string | null | undefined, string | null>;
  // Preenchida pelo banco com usuario_atual().
  criado_por: ColumnType<string | null, never, never>;
  criado_em: Generated<Date>;
  alterado_por: ColumnType<string | null, never, string | null>;
  alterado_em: ColumnType<Date | null, never, Date>;
  excluido_por: ColumnType<string | null, never, string | null>;
  excluido_em: ColumnType<Date | null, never, Date>;
}

export interface TabelaEtapas {
  id: Generated<string>;
  // Preenchida pelo banco com empresa_atual(); o RLS rejeita outro valor.
  empresa_id: Generated<string>;
  obra_id: string;
  nome: string;
  ordem: number;
  peso: number;
  percentual_concluido: Generated<number>;
  // Preenchida pelo banco com usuario_atual().
  criado_por: ColumnType<string | null, never, never>;
  criado_em: Generated<Date>;
  alterado_por: ColumnType<string | null, never, string | null>;
  alterado_em: ColumnType<Date | null, never, Date>;
  arquivada_por: ColumnType<string | null, never, string | null>;
  arquivada_em: ColumnType<Date | null, never, Date>;
}

export interface TabelaEtapasHistorico {
  id: Generated<string>;
  empresa_id: Generated<string>;
  etapa_id: string;
  de: number;
  para: number;
  criado_por: ColumnType<string | null, never, never>;
  criado_em: Generated<Date>;
}

export interface TabelaDiarioRegistros {
  id: Generated<string>;
  // Preenchida pelo banco com empresa_atual(); o RLS rejeita outro valor.
  empresa_id: Generated<string>;
  obra_id: string;
  // date: lida com to_char(...) como AAAA-MM-DD, para não passar por fuso.
  data: ColumnType<Date, string, string>;
  clima: 'sol' | 'nublado' | 'chuva' | 'chuva_forte';
  equipe: number;
  servicos: string;
  // Preenchida pelo banco com usuario_atual().
  criado_por: ColumnType<string | null, never, never>;
  criado_em: Generated<Date>;
  alterado_por: ColumnType<string | null, never, string | null>;
  alterado_em: ColumnType<Date | null, never, Date>;
}

export interface TabelaEquipePessoas {
  id: Generated<string>;
  // Preenchida pelo banco com empresa_atual(); o RLS rejeita outro valor.
  empresa_id: Generated<string>;
  nome: string;
  funcao: string;
  criado_em: Generated<Date>;
  arquivada_em: ColumnType<Date | null, never, Date | null>;
}

export interface TabelaDiarioPresencas {
  // Preenchida pelo banco com empresa_atual(); o RLS rejeita outro valor.
  empresa_id: Generated<string>;
  registro_id: string;
  pessoa_id: string;
  funcao: string;
}

export interface TabelaArquivos {
  id: Generated<string>;
  // Preenchida pelo banco com empresa_atual(); o RLS rejeita outro valor.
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
  // Preenchida pelo banco com usuario_atual().
  criado_por: ColumnType<string | null, never, never>;
  criado_em: Generated<Date>;
  // As únicas colunas que a aplicação pode mudar (grant por coluna).
  excluido_por: ColumnType<string | null, never, string | null>;
  excluido_em: ColumnType<Date | null, never, Date>;
  // date: lida com to_char(...) como AAAA-MM-DD, para não passar por fuso.
  // A app também pode mudar (mover a foto para outro dia, #72).
  data_do_diario: ColumnType<Date, string | undefined, string>;
}

export interface TabelaLinksDoDono {
  id: Generated<string>;
  // Preenchida pelo banco com empresa_atual(); o RLS rejeita outro valor.
  empresa_id: Generated<string>;
  obra_id: ColumnType<string, string, never>;
  // sha256 do token (32 bytes). O token em si nunca é gravado.
  token_hash: ColumnType<Buffer, Buffer, never>;
  vale_ate: ColumnType<Date, Date, never>;
  // Preenchida pelo banco com usuario_atual().
  criado_por: ColumnType<string | null, never, never>;
  criado_em: Generated<Date>;
  // As únicas colunas que a aplicação pode mudar (grant por coluna).
  revogado_por: ColumnType<string | null, never, string | null>;
  revogado_em: ColumnType<Date | null, never, Date>;
}

// A aplicação só lê a assinatura (select). Quem muda é a cobrança (#79), com o
// papel obramed_cobranca; a linha nasce no banco junto com a empresa.
export interface TabelaAssinaturas {
  empresa_id: ColumnType<string, never, never>;
  plano: ColumnType<'free' | 'pro', never, never>;
  situacao: ColumnType<'teste' | 'ativa' | 'atrasada' | 'cancelada', never, never>;
  teste_ate: ColumnType<Date | null, never, never>;
  pago_ate: ColumnType<Date | null, never, never>;
  gateway: ColumnType<string | null, never, never>;
  gateway_cliente_id: ColumnType<string | null, never, never>;
  gateway_assinatura_id: ColumnType<string | null, never, never>;
  atualizado_em: ColumnType<Date, never, never>;
  // Migração 0011 (#79). A app só lê; quem grava são as funções do banco.
  ciclo: ColumnType<'mensal' | 'anual' | null, never, never>;
  forma_de_pagamento: ColumnType<'cartao' | 'pix' | null, never, never>;
  final_do_cartao: ColumnType<string | null, never, never>;
  proxima_cobranca: ColumnType<Date | null, never, never>;
  cobranca_pendente_id: ColumnType<string | null, never, never>;
  gateway_checkout_id: ColumnType<string | null, never, never>;
}

export interface BancoObramed {
  usuarios: TabelaUsuarios;
  sessoes: TabelaSessoes;
  tentativas_login: TabelaTentativasLogin;
  empresas: TabelaEmpresas;
  membros: TabelaMembros;
  obras: TabelaObras;
  lancamentos: TabelaLancamentos;
  etapas: TabelaEtapas;
  etapas_historico: TabelaEtapasHistorico;
  diario_registros: TabelaDiarioRegistros;
  equipe_pessoas: TabelaEquipePessoas;
  diario_presencas: TabelaDiarioPresencas;
  arquivos: TabelaArquivos;
  links_do_dono: TabelaLinksDoDono;
  assinaturas: TabelaAssinaturas;
}
