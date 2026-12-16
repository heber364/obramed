import 'server-only';
import { del, get, put } from '@vercel/blob';
import type { ArmazenamentoDeArquivos } from '@/dominio/armazenamento';

/**
 * Adaptador da porta ArmazenamentoDeArquivos no Vercel Blob privado (#13).
 * Store privado: nenhum objeto tem link público, e a leitura passa sempre pela
 * rota da app, que confere a sessão e a tabela arquivos.
 *
 * As credenciais vêm do ambiente, lidas pelo próprio SDK: BLOB_READ_WRITE_TOKEN,
 * que a Vercel cria ao ligar o store ao projeto, ou VERCEL_OIDC_TOKEN com
 * BLOB_STORE_ID. Nada de token no código.
 */
export interface SdkDoBlob {
  put: typeof put;
  get: typeof get;
  del: typeof del;
}

export function criarArmazenamentoBlob(sdk: SdkDoBlob = { put, get, del }): ArmazenamentoDeArquivos {
  return {
    async gravar(chave, bytes, tipo) {
      // Sem sufixo aleatório (a chave já é aleatória e é a que a tabela guarda)
      // e sem sobrescrever: chave repetida dá erro, como a porta pede.
      await sdk.put(chave, Buffer.from(bytes), {
        access: 'private',
        addRandomSuffix: false,
        allowOverwrite: false,
        contentType: tipo,
      });
    },

    async ler(chave) {
      const achado = await sdk.get(chave, { access: 'private' });
      if (!achado || achado.statusCode !== 200) return null;
      return { bytes: achado.stream, tamanho: achado.blob.size };
    },

    async apagar(chave) {
      await sdk.del(chave);
    },
  };
}
