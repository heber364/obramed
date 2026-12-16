import { describe, expect, it, vi } from 'vitest';
import { criarArmazenamentoBlob, type SdkDoBlob } from '@/infra/vercel-blob/armazenamento-blob';

vi.mock('server-only', () => ({}));

function sdkFalso() {
  const put = vi.fn(async () => ({}) as never);
  const get = vi.fn(async (): Promise<unknown> => null);
  const del = vi.fn(async () => undefined);
  return { put, get, del, sdk: { put, get, del } as unknown as SdkDoBlob };
}

describe('armazenamento no Vercel Blob privado', () => {
  it('grava privado, sem sufixo aleatório e sem sobrescrever', async () => {
    const f = sdkFalso();
    await criarArmazenamentoBlob(f.sdk).gravar('f/abc', new Uint8Array([1, 2, 3]), 'image/jpeg');
    expect(f.put).toHaveBeenCalledTimes(1);
    const [chave, corpo, opcoes] = f.put.mock.calls[0] as unknown as [
      string,
      Buffer,
      Record<string, unknown>,
    ];
    expect(chave).toBe('f/abc');
    expect([...corpo]).toEqual([1, 2, 3]);
    expect(opcoes).toEqual({
      access: 'private',
      addRandomSuffix: false,
      allowOverwrite: false,
      contentType: 'image/jpeg',
    });
  });

  it('deixa passar o erro de chave repetida', async () => {
    const f = sdkFalso();
    f.put.mockRejectedValueOnce(new Error('This blob already exists'));
    await expect(
      criarArmazenamentoBlob(f.sdk).gravar('f/abc', new Uint8Array([1]), 'image/png'),
    ).rejects.toThrow();
  });

  it('lê privado e devolve o fluxo e o tamanho', async () => {
    const f = sdkFalso();
    const fluxo = new ReadableStream<Uint8Array>();
    f.get.mockResolvedValueOnce({ statusCode: 200, stream: fluxo, blob: { size: 42 } });
    const lido = await criarArmazenamentoBlob(f.sdk).ler('f/abc');
    expect(f.get).toHaveBeenCalledWith('f/abc', { access: 'private' });
    expect(lido).toEqual({ bytes: fluxo, tamanho: 42 });
  });

  it('devolve null quando a chave não existe', async () => {
    const f = sdkFalso();
    expect(await criarArmazenamentoBlob(f.sdk).ler('f/nada')).toBeNull();
  });

  it('apaga pela chave', async () => {
    const f = sdkFalso();
    await criarArmazenamentoBlob(f.sdk).apagar('f/abc');
    expect(f.del).toHaveBeenCalledWith('f/abc');
  });
});
