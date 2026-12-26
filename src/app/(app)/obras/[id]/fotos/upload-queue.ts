import { photos as T } from '@/i18n/pt-BR/photos';
import { CONCURRENT_UPLOADS, REJECTION_REASONS } from './photo-helpers';

// Photo upload queue (#13), without React: the screen subscribes and redraws on each
// change (useSyncExternalStore). Up to 3 uploads at once; one failure does not
// stop the others; "Tentar" puts back in the queue only the ones that failed.

export type ItemState = 'fila' | 'preparando' | 'enviando' | 'falhou';

export interface QueueItem {
  uid: number;
  name: string;
  /** Local URL (blob:) of the chosen photo, to show in the grid right away. */
  preview: string;
  state: ItemState;
  /** 0 to 100 while uploading. */
  progress: number;
  /** Why it did not upload, when the state is falhou. */
  error: string | undefined;
}

export interface Rejection {
  name: string;
  reason: string;
}

export interface QueueSnapshot {
  items: readonly QueueItem[];
  rejected: readonly Rejection[];
  /** Photos of this batch (since the queue was last empty) and how many already went up. */
  total: number;
  done: number;
}

/** The server refused the photo because of its content: it goes to the rejected list. */
export class RejectedPhoto extends Error {}

export interface Prepared {
  photo: Blob;
  thumbnail: Blob;
}

export interface QueueDependencies<P = Prepared> {
  prepare(file: Blob): Promise<P>;
  upload(prepared: P, onProgress: (percent: number) => void): Promise<void>;
  onSent(): void;
  releasePreview(url: string): void;
}

interface Internal<P> {
  visible: QueueItem;
  file: Blob;
  /** Already shrunk: "Tentar" does not shrink again. */
  prepared: P | undefined;
}

export interface UploadQueue {
  add(files: { name: string; file: Blob; preview: string }[], rejected?: Rejection[]): void;
  tryAgain(): void;
  forgetRejected(): void;
  retrato(): QueueSnapshot;
  subscribe(onChange: () => void): () => void;
}

export function createUploadQueue<P = Prepared>(deps: QueueDependencies<P>): UploadQueue {
  let items: Internal<P>[] = [];
  let rejected: Rejection[] = [];
  let total = 0;
  let done = 0;
  let active = 0;
  let nextUid = 1;
  let currentSnapshot: QueueSnapshot = { items: [], rejected: [], total: 0, done: 0 };
  const listeners = new Set<() => void>();

  function publish() {
    if (items.length === 0) {
      total = 0;
      done = 0;
    }
    currentSnapshot = {
      items: items.map((i) => i.visible),
      rejected: [...rejected],
      total,
      done,
    };
    for (const listen of listeners) listen();
  }

  function update(uid: number, patch: Partial<QueueItem>, prepared?: P) {
    items = items.map((i) =>
      i.visible.uid === uid
        ? { ...i, visible: { ...i.visible, ...patch }, prepared: prepared ?? i.prepared }
        : i,
    );
    publish();
  }

  function remove(uid: number) {
    const item = items.find((i) => i.visible.uid === uid);
    if (item) deps.releasePreview(item.visible.preview);
    items = items.filter((i) => i.visible.uid !== uid);
  }

  async function send(item: Internal<P>) {
    const { uid, name } = item.visible;
    active += 1;
    try {
      let prepared = item.prepared;
      if (prepared === undefined) {
        update(uid, { state: 'preparando', progress: 0 });
        try {
          prepared = await deps.prepare(item.file);
        } catch {
          // The browser could not open it: it is not a usable photo.
          rejected = [...rejected, { name, reason: REJECTION_REASONS.tipo }];
          total -= 1;
          remove(uid);
          publish();
          return;
        }
      }
      update(uid, { state: 'enviando', progress: 0 }, prepared);
      try {
        await deps.upload(prepared, (p) => update(uid, { progress: p }));
      } catch (error) {
        if (error instanceof RejectedPhoto) {
          rejected = [...rejected, { name, reason: error.message }];
          total -= 1;
          remove(uid);
          publish();
        } else {
          update(uid, {
            state: 'falhou',
            error: error instanceof Error && error.message ? error.message : T.uploadErrors.offline,
          });
        }
        return;
      }
      done += 1;
      remove(uid);
      publish();
      deps.onSent();
    } finally {
      active -= 1;
      pump();
    }
  }

  function pump() {
    for (const item of items) {
      if (active >= CONCURRENT_UPLOADS) return;
      if (item.visible.state === 'fila') void send(item);
    }
  }

  return {
    add(files, newRejected = []) {
      for (const a of files) {
        const visible: QueueItem = {
          uid: nextUid++,
          name: a.name,
          preview: a.preview,
          state: 'fila',
          progress: 0,
          error: undefined,
        };
        items = [...items, { visible, file: a.file, prepared: undefined }];
        total += 1;
      }
      rejected = [...rejected, ...newRejected];
      publish();
      pump();
    },
    tryAgain() {
      items = items.map((i) =>
        i.visible.state === 'falhou'
          ? { ...i, visible: { ...i.visible, state: 'fila', progress: 0, error: undefined } }
          : i,
      );
      publish();
      pump();
    },
    forgetRejected() {
      rejected = [];
      publish();
    },
    retrato: () => currentSnapshot,
    subscribe(onChange) {
      listeners.add(onChange);
      return () => listeners.delete(onChange);
    },
  };
}
