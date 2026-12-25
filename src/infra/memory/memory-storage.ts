import type { FileStorage } from '@/domain/storage';

/**
 * Armazenamento em memória: serve para os testes e para o `next dev`, onde
 * não há Blob. Some quando o processo reinicia, então nunca é usado em
 * produção (veja src/infra/storage.ts).
 */
export function criarArmazenamentoEmMemoria(): FileStorage & { chaves(): string[] } {
  const objetos = new Map<string, Uint8Array>();
  return {
    async write(chave, bytes) {
      if (objetos.has(chave)) throw new Error('objeto já existe');
      objetos.set(chave, bytes.slice());
    },
    async read(chave) {
      const bytes = objetos.get(chave);
      if (!bytes) return null;
      const copia = bytes.slice();
      return {
        size: copia.length,
        bytes: new ReadableStream<Uint8Array>({
          start(controle) {
            controle.enqueue(copia);
            controle.close();
          },
        }),
      };
    },
    async delete(chave) {
      objetos.delete(chave);
    },
    chaves() {
      return [...objetos.keys()];
    },
  };
}
