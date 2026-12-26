import type { ImageType } from './entities';

/**
 * Port for storing the photo bytes (#13). In production, private Vercel
 * Blob; in development and tests, an in-memory adapter. Switching to MinIO or
 * S3 later means writing another adapter for this port.
 *
 * The port knows nothing about companies: the key is just random, and what ties
 * a photo to a company is the files table, where RLS protects it. That is why
 * nothing here creates a public link: reading always goes through the app route,
 * which checks the session.
 */
export interface FileStorage {
  /** Writes a new object. A key that already exists is an error: it never overwrites. */
  write(key: string, bytes: Uint8Array, type: ImageType): Promise<void>;
  /** null if the key does not exist. */
  read(key: string): Promise<{ bytes: ReadableStream<Uint8Array>; size: number } | null>;
  /** Deleting a key that does not exist is not an error. */
  delete(key: string): Promise<void>;
}
