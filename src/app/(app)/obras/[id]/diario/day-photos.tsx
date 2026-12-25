'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { IconeCamera, IconeErro, IconeGaleria } from '@/app/icons';
import { dailyLog as T } from '@/i18n/pt-BR/daily-log';
import { createUploadQueue, type QueueSnapshot } from '../fotos/upload-queue';
import { shrinkPhoto } from '../fotos/shrink';
import { uploadTo } from '../fotos/upload';
import {
  FULL_DAY,
  ACCEPTED_TYPES,
  dayCount,
  itemBand,
  rejectionReason,
  photoLabel,
  failuresText,
  rejectionsText,
  slotsOnDay,
  type ScreenPhoto,
} from '../fotos/photo-helpers';
import { PhotosViewer, type ViewerControl } from '../fotos/photo-viewer';

const NO_QUEUE: QueueSnapshot = { items: [], rejected: [], total: 0, done: 0 };

/** Keeps the chosen date so the upload reads it when the photo goes up. */
function createUploadDay(initial: string) {
  let current = initial;
  return {
    ler: () => current,
    trocar: (date: string) => {
      current = date;
    },
  };
}

/** Joins the server photos and the ones just uploaded, without repeats and without the deleted ones. */
export function photosOnScreen(
  fromServer: readonly ScreenPhoto[],
  sent: readonly ScreenPhoto[],
  deleted: ReadonlySet<string>,
): ScreenPhoto[] {
  const seen = new Set<string>();
  const list: ScreenPhoto[] = [];
  for (const photo of [...fromServer, ...sent]) {
    if (seen.has(photo.id) || deleted.has(photo.id)) continue;
    seen.add(photo.id);
    list.push(photo);
  }
  return list;
}

/**
 * Server photos the form shows for the chosen date (issue 145).
 * - Editing a day: the photos follow the record, so they stay when its date changes.
 * - New day: the photos belong to the date they were loaded for. Another date
 *   shows that date's own photos (or none until they arrive), never today's.
 */
export function serverPhotosForDate({
  followsTheDay,
  loaded,
  fetched,
  date,
}: {
  followsTheDay: boolean;
  loaded: readonly ScreenPhoto[];
  fetched: { date: string; photos: readonly ScreenPhoto[] };
  date: string;
}): ScreenPhoto[] {
  if (followsTheDay) return [...loaded];
  return fetched.date === date ? [...fetched.photos] : [];
}

/**
 * "Fotos do dia" in the diary form (#72). Each photo is uploaded right away,
 * linked to the date chosen in the form; on save, the photos shown here
 * go with the day (also if the date changed). Up to 10 per day.
 */
export function DayPhotos({
  projectId,
  date,
  photos,
  onChangeUpload,
}: {
  projectId: string;
  /** Date chosen in the form right now (YYYY-MM-DD). */
  date: string;
  /** Photos the day already had when the form opened. */
  photos: ScreenPhoto[];
  /** Tells the form whether a photo is still uploading, to hold Save. */
  onChangeUpload: (uploading: boolean) => void;
}) {
  const [uploadDay] = useState(() => createUploadDay(date));
  useEffect(() => uploadDay.trocar(date), [uploadDay, date]);

  const [sent, setSent] = useState<ScreenPhoto[]>([]);
  const [deleted, setDeleted] = useState<ReadonlySet<string>>(() => new Set());
  const [queue] = useState(() =>
    createUploadQueue({
      prepare: shrinkPhoto,
      upload: uploadTo(projectId, {
        day: uploadDay.ler,
        onUpload: (id, day) =>
          setSent((current) => [
            ...current,
            { id, createdAt: new Date().toISOString(), createdByName: null, diaryDate: day ?? date },
          ]),
      }),
      onSent: () => {},
      releasePreview: (url) => URL.revokeObjectURL(url),
    }),
  );
  const upload = useSyncExternalStore(queue.subscribe, queue.retrato, () => NO_QUEUE);

  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const viewer = useRef<ViewerControl>(null);
  const thumbnails = useRef(new Map<string, HTMLButtonElement>());

  const uploading = upload.items.some((i) => i.state !== 'falhou');
  useEffect(() => {
    onChangeUpload(uploading);
  }, [uploading, onChangeUpload]);

  // Leaving the page mid-upload loses the missing photos: the browser warns.
  const inQueue = upload.items.length > 0;
  useEffect(() => {
    if (!inQueue) return;
    const notify = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', notify);
    return () => window.removeEventListener('beforeunload', notify);
  }, [inQueue]);

  const list = photosOnScreen(photos, sent, deleted);
  const slots = slotsOnDay(list.length, upload.items.length);
  const failures = upload.items.filter((i) => i.state === 'falhou');
  const rejection = rejectionsText(upload.rejected.length, upload.total);

  function choose(files: FileList | null) {
    if (!files || files.length === 0) return;
    const accepted: { name: string; file: Blob; preview: string }[] = [];
    const rejected: { name: string; reason: string }[] = [];
    for (const file of Array.from(files)) {
      const reason = rejectionReason(file) ?? (accepted.length >= slots ? FULL_DAY : undefined);
      if (reason) rejected.push({ name: file.name, reason });
      else accepted.push({ name: file.name, file, preview: URL.createObjectURL(file) });
    }
    queue.add(accepted, rejected);
  }

  return (
    <div className="campo">
      <div className="campo__topo">
        <p className="campo__rotulo" id="dia-fotos-rotulo">
          {T.photos.label}
        </p>
        <span className="campo__ajuda">{dayCount(list.length + upload.items.length)}</span>
      </div>

      {list.map((photo) => (
        <input key={photo.id} type="hidden" name="foto" value={photo.id} />
      ))}

      {failures.length > 0 && (
        <div className="aviso aviso--erro" role="alert">
          <IconeErro />
          <div className="pilha pilha--estreita">
            <p>
              {failuresText(failures.length)} {failures[0]?.error}
            </p>
            <button type="button" className="botao botao--secundario" onClick={() => queue.tryAgain()}>
              {T.photos.retry}
            </button>
          </div>
        </div>
      )}

      {upload.rejected.length > 0 && (
        <div className="aviso aviso--erro" role="alert">
          <IconeErro />
          <div className="pilha pilha--estreita">
            <p className="aviso__titulo">{rejection.title}</p>
            {upload.items.length > 0 && <p>{rejection.detail}</p>}
            <ul className="recusas">
              {upload.rejected.map((r, i) => (
                <li key={i}>
                  <strong>{r.name}</strong>: {r.reason}
                </li>
              ))}
            </ul>
            <button type="button" className="botao botao--secundario" onClick={() => queue.forgetRejected()}>
              {T.photos.understood}
            </button>
          </div>
        </div>
      )}

      <ul className="fotos-grade" aria-labelledby="dia-fotos-rotulo">
        {list.map((photo, i) => (
          <li key={photo.id}>
            <button
              ref={(el) => {
                if (el) thumbnails.current.set(photo.id, el);
                else thumbnails.current.delete(photo.id);
              }}
              type="button"
              className="foto-miniatura"
              aria-label={photoLabel(i + 1, photo)}
              onClick={() => viewer.current?.openAt(i)}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- app route with a session, no optimization */}
              <img src={`/fotos/${photo.id}/miniatura`} alt="" loading="lazy" decoding="async" />
            </button>
          </li>
        ))}
        {upload.items.map((item) => (
          <li key={`envio-${item.uid}`}>
            <span className={`foto-miniatura${item.state === 'falhou' ? ' foto-miniatura--falhou' : ''}`}>
              {/* eslint-disable-next-line @next/next/no-img-element -- prévia local (blob:), sem otimização */}
              <img src={item.preview} alt={T.photos.chosen(item.name)} />
              <span className="foto-miniatura__estado">
                {item.state === 'falhou' && <IconeErro />}
                {itemBand(item)}
                {item.state === 'enviando' && (
                  <span className="progresso progresso--fina" aria-hidden="true">
                    <span className="progresso__barra" style={{ width: `${item.progress}%` }} />
                  </span>
                )}
              </span>
            </span>
          </li>
        ))}
        {slots > 0 && (
          <>
            <li>
              <button type="button" className="foto-acrescentar" onClick={() => camera.current?.click()}>
                <IconeCamera />
                {T.photos.takePhoto}
              </button>
            </li>
            <li>
              <button
                type="button"
                className="foto-acrescentar foto-acrescentar--suave"
                onClick={() => gallery.current?.click()}
              >
                <IconeGaleria />
                {T.photos.gallery}
              </button>
            </li>
          </>
        )}
      </ul>

      <p className="campo__ajuda">{slots > 0 ? T.photos.tapToView : T.photos.dayFull(FULL_DAY)}</p>

      <input
        ref={camera}
        className="so-leitor"
        type="file"
        accept={ACCEPTED_TYPES}
        capture="environment"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          choose(e.currentTarget.files);
          e.currentTarget.value = '';
        }}
      />
      <input
        ref={gallery}
        className="so-leitor"
        type="file"
        accept={ACCEPTED_TYPES}
        multiple
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          choose(e.currentTarget.files);
          e.currentTarget.value = '';
        }}
      />

      <PhotosViewer
        ref={viewer}
        projectId={projectId}
        photos={list}
        onClose={(photo) => photo && thumbnails.current.get(photo.id)?.focus()}
        onDelete={(photo) => setDeleted((current) => new Set([...current, photo.id]))}
      />
    </div>
  );
}
