import type { FileStorage } from '@/domain/storage';

/**
 * In-memory storage: used by tests and by `next dev`, where there is no Blob.
 * It disappears when the process restarts, so it is never used in production
 * (see src/infra/storage.ts).
 */
export function createMemoryStorage(): FileStorage & { keys(): string[] } {
  const objects = new Map<string, Uint8Array>();
  return {
    async write(key, bytes) {
      if (objects.has(key)) throw new Error('objeto já existe');
      objects.set(key, bytes.slice());
    },
    async read(key) {
      const bytes = objects.get(key);
      if (!bytes) return null;
      const copy = bytes.slice();
      return {
        size: copy.length,
        bytes: new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(copy);
            controller.close();
          },
        }),
      };
    },
    async delete(key) {
      objects.delete(key);
    },
    keys() {
      return [...objects.keys()];
    },
  };
}
