import { describe, expect, it, vi } from 'vitest';
import { RejectedPhoto, createUploadQueue } from '@/app/(app)/obras/[id]/fotos/upload-queue';
import { REJECTION_REASONS } from '@/app/(app)/obras/[id]/fotos/photo-helpers';

/** Promessa que o teste resolve quando quiser. */
function adiada() {
  let resolver!: () => void;
  let rejeitar!: (e: unknown) => void;
  const promessa = new Promise<void>((ok, falha) => {
    resolver = ok;
    rejeitar = falha;
  });
  return { promessa, resolver, rejeitar };
}

const esperar = () => new Promise((r) => setTimeout(r, 0));
const arquivo = (nome: string) => ({ name: nome, file: new Blob([nome]), preview: `blob:${nome}` });

function montar() {
  const envios: { nome: string; adiada: ReturnType<typeof adiada>; progress: (p: number) => void }[] = [];
  const prepare = vi.fn(async (b: Blob) => ({ name: await b.text() }));
  const onSent = vi.fn();
  const releasePreview = vi.fn();
  const fila = createUploadQueue<{ name: string }>({
    prepare,
    upload: (p, progress) => {
      const a = adiada();
      envios.push({ nome: p.name, adiada: a, progress });
      return a.promessa;
    },
    onSent,
    releasePreview,
  });
  return { fila, envios, prepare, onSent, releasePreview };
}

describe('fila de envio das fotos', () => {
  it('envia até 3 ao mesmo tempo e o resto espera', async () => {
    const { fila, envios } = montar();
    fila.add(['a', 'b', 'c', 'd', 'e'].map(arquivo));
    await esperar();
    expect(envios.map((e) => e.nome)).toEqual(['a', 'b', 'c']);
    expect(fila.retrato().items.map((i) => i.state)).toEqual([
      'enviando',
      'enviando',
      'enviando',
      'fila',
      'fila',
    ]);
    envios[0]?.adiada.resolver();
    await esperar();
    await esperar();
    expect(envios.map((e) => e.nome)).toEqual(['a', 'b', 'c', 'd']);
    expect(fila.retrato()).toMatchObject({ total: 5, done: 1 });
  });

  it('mostra o progress e tira a foto enviada, soltando a prévia', async () => {
    const { fila, envios, onSent, releasePreview } = montar();
    fila.add([arquivo('a')]);
    await esperar();
    envios[0]?.progress(64);
    expect(fila.retrato().items[0]).toMatchObject({ state: 'enviando', progress: 64 });
    envios[0]?.adiada.resolver();
    await esperar();
    expect(fila.retrato().items).toEqual([]);
    expect(fila.retrato()).toMatchObject({ total: 0, done: 0 });
    expect(onSent).toHaveBeenCalledTimes(1);
    expect(releasePreview).toHaveBeenCalledWith('blob:a');
  });

  it('uma falha não para as outras, e Tentar reenvia só a que falhou sem reduzir de novo', async () => {
    const { fila, envios, prepare } = montar();
    fila.add([arquivo('a'), arquivo('b')]);
    await esperar();
    envios[0]?.adiada.rejeitar(new Error('Sem internet.'));
    envios[1]?.adiada.resolver();
    await esperar();
    expect(fila.retrato().items).toEqual([
      expect.objectContaining({ name: 'a', state: 'falhou', error: 'Sem internet.' }),
    ]);
    fila.tryAgain();
    await esperar();
    expect(envios.map((e) => e.nome)).toEqual(['a', 'b', 'a']);
    expect(prepare).toHaveBeenCalledTimes(2);
  });

  it('foto recusada pelo servidor ou que o navegador não abre vai para as recusadas', async () => {
    const { fila, envios, prepare } = montar();
    prepare.mockRejectedValueOnce(new Error('não abriu'));
    fila.add([arquivo('x'), arquivo('y')], [{ name: 'z.pdf', reason: REJECTION_REASONS.tipo }]);
    await esperar();
    envios[0]?.adiada.rejeitar(new RejectedPhoto('Foto animada não entra. Use uma foto parada.'));
    await esperar();
    expect(fila.retrato().rejected).toEqual([
      { name: 'z.pdf', reason: REJECTION_REASONS.tipo },
      { name: 'x', reason: REJECTION_REASONS.tipo },
      { name: 'y', reason: 'Foto animada não entra. Use uma foto parada.' },
    ]);
    expect(fila.retrato().items).toEqual([]);
    fila.forgetRejected();
    expect(fila.retrato().rejected).toEqual([]);
  });

  it('avisa quem assina a cada mudança e deixa de avisar ao sair', async () => {
    const { fila } = montar();
    const ouvir = vi.fn();
    const sair = fila.subscribe(ouvir);
    fila.add([arquivo('a')]);
    expect(ouvir).toHaveBeenCalled();
    sair();
    ouvir.mockClear();
    fila.forgetRejected();
    expect(ouvir).not.toHaveBeenCalled();
  });
});
