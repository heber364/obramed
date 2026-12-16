import 'server-only';
import type { ArmazenamentoDeArquivos } from '@/dominio/armazenamento';
import { criarArmazenamentoEmMemoria } from './memoria/armazenamento-em-memoria';

/**
 * Ponto único onde o app escolhe o armazenamento das fotos. Fora de produção,
 * fica em memória. Em produção, enquanto o adaptador do Vercel Blob não
 * entra, devolve undefined e o envio responde que as fotos ainda não estão
 * ligadas: guardar em memória lá perderia as fotos a cada nova instância.
 */
const global = globalThis as { armazenamentoObramed?: ArmazenamentoDeArquivos };

export function armazenamento(): ArmazenamentoDeArquivos | undefined {
  if (process.env.NODE_ENV === 'production') return undefined;
  global.armazenamentoObramed ??= criarArmazenamentoEmMemoria();
  return global.armazenamentoObramed;
}
