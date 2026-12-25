import { photos as T } from '@/i18n/pt-BR/photos';
import { RejectedPhoto, type Prepared } from './upload-queue';

// Upload of an already shrunk photo to the app route (#13), with progress.
// No React: the gallery and the diary's "Fotos do dia" (#72) use the same one.

export interface UploadOptions {
  /** Diary day to link the photo to (YYYY-MM-DD), read when the upload happens. Without it, the server uses today. */
  day?: () => string;
  /** The server saved it: id of the new photo and the day sent. */
  onUpload?: (id: string, day: string | undefined) => void;
}

function readJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    // No JSON: the session probably expired and the sign-in screen came back.
    return undefined;
  }
}

export function uploadTo(projectId: string, options: UploadOptions = {}) {
  return (p: Prepared, onProgress: (percent: number) => void) =>
    new Promise<void>((ok, failure) => {
      const day = options.day?.();
      const body = new FormData();
      body.append('foto', p.photo, 'foto.jpg');
      body.append('miniatura', p.thumbnail, 'miniatura.jpg');
      if (day) body.append('dia', day);
      const xhr = new XMLHttpRequest();
      xhr.open('POST', `/obras/${projectId}/fotos/enviar`);
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
      };
      xhr.onerror = () => failure(new Error(T.uploadErrors.offline));
      xhr.onload = () => {
        const read = readJson(xhr.responseText);
        const field = (name: string) =>
          read && typeof read === 'object' && name in read
            ? (read as Record<string, unknown>)[name]
            : undefined;
        if (xhr.status === 201) {
          const id = field('id');
          if (typeof id === 'string') options.onUpload?.(id, day);
          return ok();
        }
        const error = field('erro');
        const message = typeof error === 'string' ? error : undefined;
        if (xhr.status === 400) return failure(new RejectedPhoto(message ?? T.uploadErrors.unreadable));
        failure(new Error(message ?? T.uploadErrors.signIn));
      };
      xhr.send(body);
    });
}
