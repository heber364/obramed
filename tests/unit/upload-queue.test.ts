import { describe, expect, it, vi } from 'vitest';
import { RejectedPhoto, createUploadQueue } from '@/app/(app)/obras/[id]/fotos/upload-queue';
import { REJECTION_REASONS } from '@/app/(app)/obras/[id]/fotos/photo-helpers';

/** Promise that the test resolves whenever it wants. */
function postponed() {
  let resolveIt!: () => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<void>((ok, failure) => {
    resolveIt = ok;
    reject = failure;
  });
  return { promise, resolve: resolveIt, reject };
}

const wait = () => new Promise((r) => setTimeout(r, 0));
const file = (name: string) => ({ name: name, file: new Blob([name]), preview: `blob:${name}` });

function build() {
  const submissions: {
    name: string;
    postponed: ReturnType<typeof postponed>;
    progress: (p: number) => void;
  }[] = [];
  const prepare = vi.fn(async (b: Blob) => ({ name: await b.text() }));
  const onSent = vi.fn();
  const releasePreview = vi.fn();
  const queue = createUploadQueue<{ name: string }>({
    prepare,
    upload: (p, progress) => {
      const a = postponed();
      submissions.push({ name: p.name, postponed: a, progress });
      return a.promise;
    },
    onSent,
    releasePreview,
  });
  return { queue, submissions, prepare, onSent, releasePreview };
}

describe('photo upload queue', () => {
  it('sends up to 3 at the same time and the rest wait', async () => {
    const { queue, submissions } = build();
    queue.add(['a', 'b', 'c', 'd', 'e'].map(file));
    await wait();
    expect(submissions.map((e) => e.name)).toEqual(['a', 'b', 'c']);
    expect(queue.retrato().items.map((i) => i.state)).toEqual([
      'enviando',
      'enviando',
      'enviando',
      'fila',
      'fila',
    ]);
    submissions[0]?.postponed.resolve();
    await wait();
    await wait();
    expect(submissions.map((e) => e.name)).toEqual(['a', 'b', 'c', 'd']);
    expect(queue.retrato()).toMatchObject({ total: 5, done: 1 });
  });

  it('shows the progress and removes the sent photo, releasing the preview', async () => {
    const { queue, submissions, onSent, releasePreview } = build();
    queue.add([file('a')]);
    await wait();
    submissions[0]?.progress(64);
    expect(queue.retrato().items[0]).toMatchObject({ state: 'enviando', progress: 64 });
    submissions[0]?.postponed.resolve();
    await wait();
    expect(queue.retrato().items).toEqual([]);
    expect(queue.retrato()).toMatchObject({ total: 0, done: 0 });
    expect(onSent).toHaveBeenCalledTimes(1);
    expect(releasePreview).toHaveBeenCalledWith('blob:a');
  });

  it('one failure does not stop the others, and Retry resends only the one that failed without shrinking again', async () => {
    const { queue, submissions, prepare } = build();
    queue.add([file('a'), file('b')]);
    await wait();
    submissions[0]?.postponed.reject(new Error('Sem internet.'));
    submissions[1]?.postponed.resolve();
    await wait();
    expect(queue.retrato().items).toEqual([
      expect.objectContaining({ name: 'a', state: 'falhou', error: 'Sem internet.' }),
    ]);
    queue.tryAgain();
    await wait();
    expect(submissions.map((e) => e.name)).toEqual(['a', 'b', 'a']);
    expect(prepare).toHaveBeenCalledTimes(2);
  });

  it('a photo refused by the server or that the browser cannot open goes to the refused ones', async () => {
    const { queue, submissions, prepare } = build();
    prepare.mockRejectedValueOnce(new Error('não abriu'));
    queue.add([file('x'), file('y')], [{ name: 'z.pdf', reason: REJECTION_REASONS.tipo }]);
    await wait();
    submissions[0]?.postponed.reject(new RejectedPhoto('Foto animada não entra. Use uma foto parada.'));
    await wait();
    expect(queue.retrato().rejected).toEqual([
      { name: 'z.pdf', reason: REJECTION_REASONS.tipo },
      { name: 'x', reason: REJECTION_REASONS.tipo },
      { name: 'y', reason: 'Foto animada não entra. Use uma foto parada.' },
    ]);
    expect(queue.retrato().items).toEqual([]);
    queue.forgetRejected();
    expect(queue.retrato().rejected).toEqual([]);
  });

  it('notifies the subscriber on every change and stops notifying on leaving', async () => {
    const { queue } = build();
    const listen = vi.fn();
    const leave = queue.subscribe(listen);
    queue.add([file('a')]);
    expect(listen).toHaveBeenCalled();
    leave();
    listen.mockClear();
    queue.forgetRejected();
    expect(listen).not.toHaveBeenCalled();
  });
});
