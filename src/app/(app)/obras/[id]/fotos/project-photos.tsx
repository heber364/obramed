'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useSyncExternalStore, useTransition } from 'react';
import { LockIcon, CameraIcon, ErrorIcon, CloseIcon, GalleryIcon, CheckIcon } from '@/app/icons';
import { ProInvitation } from '@/app/plans/pro-invite';
import {
  missingPhotosNotice,
  photosUntilNotice,
  PLAN_PHOTOS_MESSAGE,
  PLAN_ROUTE,
  photoSlots,
} from '@/app/plans/helpers';
import { photos as T } from '@/i18n/pt-BR/photos';
import { dayGroupLabel } from '@/lib/dates';
import { createUploadQueue, type QueueSnapshot } from './upload-queue';
import { shrinkPhoto } from './shrink';
import { uploadTo } from './upload';
import { PhotosViewer, type ViewerControl } from './photo-viewer';
import {
  ACCEPTED_TYPES,
  groupByDay,
  itemBand,
  rejectionReason,
  photoLabel,
  failuresText,
  rejectionsText,
  uploadText,
  photosTotal,
  type ScreenPhoto,
} from './photo-helpers';

const NO_QUEUE: QueueSnapshot = {
  items: [],
  rejected: [],
  total: 0,
  done: 0,
};

/** What the plan says about this project's photos (#75). */
export interface PhotosPlan {
  photoLimit: number | null;
  trialUsed: boolean;
  canSubscribe: boolean;
  /** Read-only project: sees the photos, does not upload or delete. */
  readOnly: boolean;
}

export function ProjectPhotos({
  projectId,
  today,
  photos,
  plan,
}: {
  projectId: string;
  today: string;
  photos: ScreenPhoto[];
  plan: PhotosPlan;
}) {
  const router = useRouter();
  const [, updateGrid] = useTransition();
  const [queue] = useState(() =>
    createUploadQueue({
      prepare: shrinkPhoto,
      upload: uploadTo(projectId),
      onSent: () => updateGrid(() => router.refresh()),
      releasePreview: (url) => URL.revokeObjectURL(url),
    }),
  );
  const upload = useSyncExternalStore(queue.subscribe, queue.retrato, () => NO_QUEUE);

  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const viewer = useRef<ViewerControl>(null);
  const thumbnails = useRef(new Map<string, HTMLButtonElement>());
  const [deleted, setDeleted] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [noticeDismissed, setNoticeDismissed] = useState(false);

  // Leaving the page mid-upload loses the missing photos: the browser warns.
  const sending = upload.items.length > 0;
  useEffect(() => {
    if (!sending) return;
    const notify = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', notify);
    return () => window.removeEventListener('beforeunload', notify);
  }, [sending]);

  function choose(list: FileList | null) {
    if (!list || list.length === 0) return;
    const accepted: { name: string; file: Blob; preview: string }[] = [];
    const rejected: { name: string; reason: string }[] = [];
    let slots = photoSlots(plan.photoLimit, photos.length, upload.items.length);
    let passed = false;
    for (const file of Array.from(list)) {
      const reason = rejectionReason(file);
      if (reason) rejected.push({ name: file.name, reason });
      else if (slots === 0) {
        rejected.push({ name: file.name, reason: PLAN_PHOTOS_MESSAGE });
        passed = true;
      } else {
        accepted.push({ name: file.name, file, preview: URL.createObjectURL(file) });
        if (slots !== null) slots -= 1;
      }
    }
    setDeleted(false);
    queue.add(accepted, rejected);
    // Chose more photos than fit on Free: the invitation explains why.
    if (passed) setInviteOpen(true);
  }

  /** With no room in the plan, tapping "Tirar foto" or "Galeria" opens the Pro invitation. */
  function chooseBy(input: React.RefObject<HTMLInputElement | null>) {
    if (photoSlots(plan.photoLimit, photos.length, upload.items.length) === 0) setInviteOpen(true);
    else input.current?.click();
  }

  function open(index: number) {
    setDeleted(false);
    viewer.current?.openAt(index);
  }

  const groups = groupByDay(photos, today);
  const indexById = new Map(photos.map((f, i) => [f.id, i]));
  const failures = upload.items.filter((i) => i.state === 'falhou');
  const empty = photos.length === 0 && upload.items.length === 0;
  const rejection = rejectionsText(upload.rejected.length, upload.total);
  const missing = noticeDismissed ? null : photosUntilNotice(plan.photoLimit, photos.length);

  // The photos being uploaded go to the top of today's group.
  const pending = upload.items.map((item) => (
    <li key={`envio-${item.uid}`}>
      <span className={`foto-miniatura${item.state === 'falhou' ? ' foto-miniatura--falhou' : ''}`}>
        {/* eslint-disable-next-line @next/next/no-img-element -- prévia local (blob:), sem otimização */}
        <img src={item.preview} alt={T.chosenPhoto(item.name)} />
        <span className="foto-miniatura__estado">
          {item.state === 'falhou' && <ErrorIcon />}
          {itemBand(item)}
          {item.state === 'enviando' && (
            <span className="progresso progresso--fina" aria-hidden="true">
              <span className="progresso__barra" style={{ width: `${item.progress}%` }} />
            </span>
          )}
        </span>
      </span>
    </li>
  ));

  return (
    <div className="pilha">
      {missing !== null && !plan.readOnly && (
        <div className="faixa-do-plano faixa-do-plano--cartao" role="status">
          <CameraIcon />
          <div className="faixa-do-plano__texto">
            <p>{missingPhotosNotice(missing)}</p>
            <Link href={PLAN_ROUTE}>{T.viewPro}</Link>
          </div>
          <button
            type="button"
            className="botao-icone"
            aria-label={T.closeNotice}
            onClick={() => setNoticeDismissed(true)}
          >
            <CloseIcon />
          </button>
        </div>
      )}

      {deleted && (
        <div className="aviso aviso--sucesso" role="status">
          <CheckIcon />
          <p>{T.deleted}</p>
        </div>
      )}

      {upload.total > 0 && failures.length < upload.items.length && (
        <div className="aviso" role="status" aria-live="polite">
          <CameraIcon />
          <div>
            <p className="aviso__titulo">{uploadText(upload.done, upload.total)}</p>
            <p>{T.keepUsing}</p>
          </div>
        </div>
      )}

      {failures.length > 0 && (
        <div className="aviso aviso--erro" role="alert">
          <ErrorIcon />
          <div className="pilha pilha--estreita">
            <p>
              {failuresText(failures.length)} {failures[0]?.error}
            </p>
            <button type="button" className="botao botao--secundario" onClick={() => queue.tryAgain()}>
              {T.retry}
            </button>
          </div>
        </div>
      )}

      {upload.rejected.length > 0 && (
        <div className="aviso aviso--erro" role="alert">
          <ErrorIcon />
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
              {T.understood}
            </button>
          </div>
        </div>
      )}

      {empty ? (
        <div className="vazio">
          <span className="vazio__icone">
            <CameraIcon />
          </span>
          <p className="vazio__titulo">{T.empty.title}</p>
          <p>{T.empty.text}</p>
          <p className="nota-privacidade">
            <LockIcon />
            {T.empty.privacy}
          </p>
        </div>
      ) : (
        <>
          <p className="resumo-filtro">{photosTotal(photos.length)}</p>
          {groups[0]?.date !== today && pending.length > 0 && (
            <section className="grupo-dia" aria-label={dayGroupLabel(today, today)}>
              <h2 className="grupo-dia__titulo">{dayGroupLabel(today, today)}</h2>
              <ul className="fotos-grade">{pending}</ul>
            </section>
          )}
          {groups.map((group) => (
            <section key={group.date} className="grupo-dia" aria-label={group.label}>
              <h2 className="grupo-dia__titulo">{group.label}</h2>
              <ul className="fotos-grade">
                {group.date === today && pending}
                {group.photos.map((photo, i) => (
                  <li key={photo.id}>
                    <button
                      ref={(el) => {
                        if (el) thumbnails.current.set(photo.id, el);
                        else thumbnails.current.delete(photo.id);
                      }}
                      type="button"
                      className="foto-miniatura"
                      aria-label={photoLabel(i + 1, photo)}
                      onClick={() => open(indexById.get(photo.id) ?? 0)}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element -- app route with a session, no optimization */}
                      <img src={`/fotos/${photo.id}/miniatura`} alt="" loading="lazy" decoding="async" />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </>
      )}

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
      <div className="barra-acoes barra-acoes--sobre-barra-inferior barra-acoes--dupla">
        <button type="button" className="botao" disabled={plan.readOnly} onClick={() => chooseBy(camera)}>
          <CameraIcon />
          {T.takePhoto}
        </button>
        <button
          type="button"
          className="botao botao--secundario"
          disabled={plan.readOnly}
          onClick={() => chooseBy(gallery)}
        >
          <GalleryIcon />
          {T.gallery}
        </button>
      </div>

      <PhotosViewer
        ref={viewer}
        projectId={projectId}
        photos={photos}
        onClose={(photo) => photo && thumbnails.current.get(photo.id)?.focus()}
        onDelete={() => setDeleted(true)}
        canDelete={!plan.readOnly}
      />
      {inviteOpen && (
        <ProInvitation
          reason="fotos"
          trialUsed={plan.trialUsed}
          canSubscribe={plan.canSubscribe}
          onClose={() => setInviteOpen(false)}
        />
      )}
    </div>
  );
}
