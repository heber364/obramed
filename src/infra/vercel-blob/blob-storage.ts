import 'server-only';
import { del, get, put } from '@vercel/blob';
import type { FileStorage } from '@/domain/storage';

/**
 * Adapter for the FileStorage port on private Vercel Blob (#13). Private store:
 * no object has a public link, and reads always go through the app route, which
 * checks the session and the arquivos table.
 *
 * Credentials come from the environment, read by the SDK itself:
 * BLOB_READ_WRITE_TOKEN, which Vercel creates when the store is linked to the
 * project, or VERCEL_OIDC_TOKEN with BLOB_STORE_ID. No token in the code.
 */
export interface BlobSdk {
  put: typeof put;
  get: typeof get;
  del: typeof del;
}

export function createBlobStorage(sdk: BlobSdk = { put, get, del }): FileStorage {
  return {
    async write(key, bytes, type) {
      // No random suffix (the key is already random and is the one the table stores)
      // and no overwriting: a repeated key is an error, as the port requires.
      await sdk.put(key, Buffer.from(bytes), {
        access: 'private',
        addRandomSuffix: false,
        allowOverwrite: false,
        contentType: type,
      });
    },

    async read(key) {
      const found = await sdk.get(key, { access: 'private' });
      if (!found || found.statusCode !== 200) return null;
      return { bytes: found.stream, size: found.blob.size };
    },

    async delete(key) {
      await sdk.del(key);
    },
  };
}
