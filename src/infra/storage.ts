import 'server-only';
import type { FileStorage } from '@/domain/storage';
import { env } from '@/lib/env';
import { createMemoryStorage } from './memory/memory-storage';
import { createBlobStorage } from './vercel-blob/blob-storage';

/**
 * Single place where the app chooses the photo storage. In production, private
 * Vercel Blob, when the store is linked to the project. Without the store
 * credentials it returns undefined and the upload answers that photos are not
 * enabled yet: keeping them in memory there would lose the photos on every new
 * instance. Outside production, storage stays in memory.
 */
const global = globalThis as { armazenamentoObramed?: FileStorage };

export function storage(): FileStorage | undefined {
  if (env.NODE_ENV === 'production') {
    if (!env.BLOB_READ_WRITE_TOKEN && !env.BLOB_STORE_ID) return undefined;
    global.armazenamentoObramed ??= createBlobStorage();
    return global.armazenamentoObramed;
  }
  global.armazenamentoObramed ??= createMemoryStorage();
  return global.armazenamentoObramed;
}
