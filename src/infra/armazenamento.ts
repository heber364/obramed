import 'server-only';
import type { ArmazenamentoDeArquivos } from '@/dominio/armazenamento';
import { env } from '@/lib/env';
import { criarArmazenamentoEmMemoria } from './memoria/armazenamento-em-memoria';
import { criarArmazenamentoBlob } from './vercel-blob/armazenamento-blob';

/**
 * Ponto único onde o app escolhe o armazenamento das fotos. Em produção, o
 * Vercel Blob privado, quando o store está ligado ao projeto. Sem as
 * credenciais do store, devolve undefined e o envio responde que as fotos
 * ainda não estão ligadas: guardar em memória lá perderia as fotos a cada
 * nova instância. Fora de produção, fica em memória.
 */
const global = globalThis as { armazenamentoObramed?: ArmazenamentoDeArquivos };

export function armazenamento(): ArmazenamentoDeArquivos | undefined {
  if (env.NODE_ENV === 'production') {
    if (!env.BLOB_READ_WRITE_TOKEN && !env.BLOB_STORE_ID) return undefined;
    global.armazenamentoObramed ??= criarArmazenamentoBlob();
    return global.armazenamentoObramed;
  }
  global.armazenamentoObramed ??= criarArmazenamentoEmMemoria();
  return global.armazenamentoObramed;
}
