import { describe, expect, it, vi } from 'vitest';
import { createBlobStorage, type BlobSdk } from '@/infra/vercel-blob/blob-storage';

vi.mock('server-only', () => ({}));

function fakeSdk() {
  const put = vi.fn(async () => ({}) as never);
  const get = vi.fn(async (): Promise<unknown> => null);
  const del = vi.fn(async () => undefined);
  return { put, get, del, sdk: { put, get, del } as unknown as BlobSdk };
}

describe('private Vercel Blob storage', () => {
  it('writes private, without a random suffix and without overwriting', async () => {
    const f = fakeSdk();
    await createBlobStorage(f.sdk).write('f/abc', new Uint8Array([1, 2, 3]), 'image/jpeg');
    expect(f.put).toHaveBeenCalledTimes(1);
    const [key, body, options] = f.put.mock.calls[0] as unknown as [string, Buffer, Record<string, unknown>];
    expect(key).toBe('f/abc');
    expect([...body]).toEqual([1, 2, 3]);
    expect(options).toEqual({
      access: 'private',
      addRandomSuffix: false,
      allowOverwrite: false,
      contentType: 'image/jpeg',
    });
  });

  it('lets the repeated-key error through', async () => {
    const f = fakeSdk();
    f.put.mockRejectedValueOnce(new Error('This blob already exists'));
    await expect(createBlobStorage(f.sdk).write('f/abc', new Uint8Array([1]), 'image/png')).rejects.toThrow();
  });

  it('reads private and returns the stream and the size', async () => {
    const f = fakeSdk();
    const flow = new ReadableStream<Uint8Array>();
    f.get.mockResolvedValueOnce({ statusCode: 200, stream: flow, blob: { size: 42 } });
    const readOne = await createBlobStorage(f.sdk).read('f/abc');
    expect(f.get).toHaveBeenCalledWith('f/abc', { access: 'private' });
    expect(readOne).toEqual({ bytes: flow, size: 42 });
  });

  it('returns null when the key does not exist', async () => {
    const f = fakeSdk();
    expect(await createBlobStorage(f.sdk).read('f/nada')).toBeNull();
  });

  it('deletes by key', async () => {
    const f = fakeSdk();
    await createBlobStorage(f.sdk).delete('f/abc');
    expect(f.del).toHaveBeenCalledWith('f/abc');
  });
});
