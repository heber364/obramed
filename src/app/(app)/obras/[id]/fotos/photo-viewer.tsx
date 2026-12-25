'use client';

import { useImperativeHandle, useRef, useState, useTransition, type PointerEvent, type Ref } from 'react';
import { IconeAvancar, IconeErro, IconeFechar, IconeVoltar } from '@/app/icons';
import { photos as T } from '@/i18n/pt-BR/photos';
import { removePhoto } from './actions';
import { descriptionToDelete, sentAt, type ScreenPhoto } from './photo-helpers';

export interface ViewerControl {
  openAt(index: number): void;
}

/**
 * Full-screen photo viewer (#13): arrows, drag sideways,
 * retry the image and delete with confirmation. The gallery, the day form
 * and the open diary day (#72) use the same one.
 */
export function PhotosViewer({
  ref,
  projectId,
  photos,
  onClose,
  onDelete,
  canDelete = true,
}: {
  ref: Ref<ViewerControl>;
  projectId: string;
  photos: ScreenPhoto[];
  /** The viewer closed with this photo open: give focus back to its thumbnail. */
  onClose?: (photo: ScreenPhoto | undefined) => void;
  /** The photo was deleted on the server and the viewer already closed. */
  onDelete?: (photo: ScreenPhoto) => void;
  /** Read-only project (#75): sees the photo, without the delete button. */
  canDelete?: boolean;
}) {
  const viewer = useRef<HTMLDialogElement>(null);
  const confirm = useRef<HTMLDialogElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const closeViewer = useRef<HTMLButtonElement>(null);
  const initialTouch = useRef<number | undefined>(undefined);

  const [openIndex, setOpenIndex] = useState<number>();
  const [imageAttempt, setImageAttempt] = useState(0);
  const [imageFailed, setImageFailed] = useState(false);
  const [deleting, startDelete] = useTransition();
  const [deleteFailure, setFailureOnDelete] = useState(false);

  useImperativeHandle(ref, () => ({
    openAt(index: number) {
      setOpenIndex(index);
      setImageAttempt(0);
      setImageFailed(false);
      viewer.current?.showModal();
      closeViewer.current?.focus();
    },
  }));

  const current = openIndex === undefined ? undefined : photos[openIndex];

  function swap(step: 1 | -1) {
    if (openIndex === undefined || photos.length === 0) return;
    setOpenIndex((openIndex + step + photos.length) % photos.length);
    setImageAttempt(0);
    setImageFailed(false);
  }

  function onCloseViewer() {
    setOpenIndex(undefined);
    onClose?.(current);
  }

  function onDrop(e: PointerEvent) {
    const startX = initialTouch.current;
    initialTouch.current = undefined;
    if (startX === undefined) return;
    const dx = e.clientX - startX;
    if (Math.abs(dx) > 50) swap(dx < 0 ? 1 : -1);
  }

  function confirmDelete() {
    const photo = current;
    if (!photo) return;
    setFailureOnDelete(false);
    startDelete(async () => {
      try {
        const r = await removePhoto(projectId, photo.id);
        if (!r.ok) return setFailureOnDelete(true);
        confirm.current?.close();
        viewer.current?.close();
        onDelete?.(photo);
      } catch {
        setFailureOnDelete(true);
      }
    });
  }

  return (
    <dialog
      ref={viewer}
      className="visor"
      aria-label={current ? T.viewer.label((openIndex ?? 0) + 1, photos.length) : T.viewer.fallbackLabel}
      onClose={onCloseViewer}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') swap(1);
        else if (e.key === 'ArrowLeft') swap(-1);
      }}
    >
      <div className="visor__topo">
        <button
          ref={closeViewer}
          type="button"
          className="botao-icone"
          aria-label={T.viewer.close}
          onClick={() => viewer.current?.close()}
        >
          <IconeFechar />
        </button>
        <p className="visor__contador">{T.viewer.counter((openIndex ?? 0) + 1, photos.length)}</p>
      </div>

      <div
        className="visor__palco"
        onPointerDown={(e) => {
          initialTouch.current = e.clientX;
        }}
        onPointerUp={onDrop}
        onPointerCancel={() => {
          initialTouch.current = undefined;
        }}
      >
        {photos.length > 1 && (
          <button
            type="button"
            className="botao-icone visor__seta"
            aria-label={T.viewer.previous}
            onClick={() => swap(-1)}
          >
            <IconeVoltar />
          </button>
        )}
        {current &&
          (imageFailed ? (
            <div className="visor__falhou">
              <p className="aviso__titulo">{T.viewer.openFailed}</p>
              <p>{T.viewer.openFailedHint}</p>
              <button
                type="button"
                className="botao botao--secundario"
                onClick={() => {
                  setImageFailed(false);
                  setImageAttempt((t) => t + 1);
                }}
              >
                {T.viewer.openAgain}
              </button>
            </div>
          ) : (
            // eslint-disable-next-line @next/next/no-img-element -- app route with a session, no optimization
            <img
              key={`${current.id}-${imageAttempt}`}
              className="visor__foto"
              src={`/fotos/${current.id}${imageAttempt > 0 ? `?de-novo=${imageAttempt}` : ''}`}
              alt={sentAt(current)}
              onError={() => {
                // Retries once on its own before showing the failure.
                if (imageAttempt === 0) setImageAttempt(1);
                else setImageFailed(true);
              }}
            />
          ))}
        {photos.length > 1 && (
          <button
            type="button"
            className="botao-icone visor__seta"
            aria-label={T.viewer.next}
            onClick={() => swap(1)}
          >
            <IconeAvancar />
          </button>
        )}
      </div>

      {current && (
        <div className="visor__rodape">
          <p>{sentAt(current)}</p>
          {current.createdByName && <p>{T.viewer.sentBy(current.createdByName)}</p>}
          {canDelete && (
            <button
              type="button"
              className="botao visor__apagar"
              onClick={() => {
                setFailureOnDelete(false);
                confirm.current?.showModal();
                cancel.current?.focus();
              }}
            >
              {T.viewer.delete}
            </button>
          )}
        </div>
      )}

      <dialog ref={confirm} className="dialogo" aria-labelledby="apagar-foto-titulo">
        <div className="pilha">
          <h2 id="apagar-foto-titulo">{T.viewer.deleteTitle}</h2>
          {current && <p>{descriptionToDelete(current)}</p>}
          <p>{T.viewer.deleteWarning}</p>
          {deleteFailure && (
            <div className="aviso aviso--erro" role="alert">
              <IconeErro />
              <p>{T.viewer.deleteFailed}</p>
            </div>
          )}
          <button
            type="button"
            className="botao botao--perigo"
            disabled={deleting}
            aria-busy={deleting || undefined}
            onClick={confirmDelete}
          >
            {deleting ? T.viewer.deleting : T.viewer.delete}
          </button>
          <button
            ref={cancel}
            type="button"
            className="botao botao--secundario"
            disabled={deleting}
            onClick={() => confirm.current?.close()}
          >
            {T.viewer.cancel}
          </button>
        </div>
      </dialog>
    </dialog>
  );
}
