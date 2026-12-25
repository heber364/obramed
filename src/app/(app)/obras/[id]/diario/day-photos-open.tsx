'use client';

import { useRef } from 'react';
import { dailyLog as T } from '@/i18n/pt-BR/daily-log';
import { photoLabel, type ScreenPhoto } from '../fotos/photo-helpers';
import { PhotosViewer, type ViewerControl } from '../fotos/photo-viewer';

/** Photos of the open day (#72): 3-column grid; tapping opens the viewer. */
export function OpenDayPhotos({
  projectId,
  photos,
  canDelete = true,
}: {
  projectId: string;
  photos: ScreenPhoto[];
  /** Read-only project (#75): no delete button in the viewer. */
  canDelete?: boolean;
}) {
  const viewer = useRef<ViewerControl>(null);
  const thumbnails = useRef(new Map<string, HTMLButtonElement>());

  return (
    <section className="pilha pilha--estreita" aria-labelledby="dia-fotos">
      <h2 id="dia-fotos" className="grupo-dia__titulo">
        {T.day.photos(photos.length)}
      </h2>
      <ul className="fotos-grade">
        {photos.map((photo, i) => (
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
      </ul>
      <PhotosViewer
        ref={viewer}
        projectId={projectId}
        photos={photos}
        onClose={(photo) => photo && thumbnails.current.get(photo.id)?.focus()}
        canDelete={canDelete}
      />
    </section>
  );
}
