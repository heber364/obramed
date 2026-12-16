import type { TipoDeImagem } from './entidades';

/**
 * Porta do armazenamento dos bytes das fotos (#13). Em produção, o Vercel
 * Blob privado; em desenvolvimento e nos testes, um adaptador em memória.
 * Trocar por MinIO ou S3 depois é escrever outro adaptador desta porta.
 *
 * A porta não sabe de empresa: a chave é só aleatória e quem liga a foto à
 * empresa é a tabela arquivos, onde o RLS protege. Por isso nada aqui gera
 * link público: a leitura passa sempre pela rota da app, que confere a sessão.
 */
export interface ArmazenamentoDeArquivos {
  /** Grava um objeto novo. Chave que já existe é erro: nunca sobrescreve. */
  gravar(chave: string, bytes: Uint8Array, tipo: TipoDeImagem): Promise<void>;
  /** null se a chave não existe. */
  ler(chave: string): Promise<{ bytes: ReadableStream<Uint8Array>; tamanho: number } | null>;
  /** Apagar chave que não existe não é erro. */
  apagar(chave: string): Promise<void>;
}
