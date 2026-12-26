import { PHOTOS_PER_DAY } from '@/domain/rules/photos';
import { photos as T } from '@/i18n/pt-BR/photos';
import { timeInSaoPaulo, todayInSaoPaulo, dayGroupLabel, weekdayAndDate } from '@/lib/dates';
import type { QueueItem } from './upload-queue';

// Small calculations of the photo screens (#13); the text is in src/i18n/pt-BR/photos.ts. No React, so they can be tested.

/** What the screen knows about each photo. Goes from the server to the browser. */
export interface ScreenPhoto {
  id: string;
  /** Upload instant, ISO. */
  createdAt: string;
  createdByName: string | null;
  /** YYYY-MM-DD: the diary day the photo belongs to (#72). */
  diaryDate: string;
}

export interface PhotoGroup {
  /** YYYY-MM-DD in São Paulo. */
  date: string;
  label: string;
  photos: ScreenPhoto[];
}

/**
 * Groups by the diary day of each photo (#72), in the order it came: the
 * repository already sorts from the newest day to the oldest.
 */
export function groupByDay(photos: ScreenPhoto[], today: string): PhotoGroup[] {
  const groups: PhotoGroup[] = [];
  for (const photo of photos) {
    const date = photo.diaryDate;
    let group = groups.at(-1);
    if (group?.date !== date) {
      group = { date, label: dayGroupLabel(date, today), photos: [] };
      groups.push(group);
    }
    group.photos.push(photo);
  }
  return groups;
}

export function photosTotal(n: number): string {
  return T.count(n);
}

/**
 * Alt text and link name: "Foto 3 de 16/12, 09h24". The date is the diary
 * day's; the time is the upload's, only when the upload was on the same day.
 */
export function photoLabel(positionOnDay: number, photo: ScreenPhoto): string {
  const moment = new Date(photo.createdAt);
  const date = photo.diaryDate;
  const day = `${date.slice(8, 10)}/${date.slice(5, 7)}`;
  return todayInSaoPaulo(moment) === date
    ? T.labelWithTime(positionOnDay, day, timeInSaoPaulo(moment))
    : T.label(positionOnDay, day);
}

/** Viewer footer: "Terça, 16/12 · 09h24". */
export function sentAt(photo: ScreenPhoto): string {
  const moment = new Date(photo.createdAt);
  return T.sentAt(weekdayAndDate(todayInSaoPaulo(moment)), timeInSaoPaulo(moment));
}

/** Delete dialog: "Foto de terça, 16/12, às 09h24." */
export function descriptionToDelete(photo: ScreenPhoto): string {
  const moment = new Date(photo.createdAt);
  const day = weekdayAndDate(todayInSaoPaulo(moment));
  return T.deleteDescription(`${day.charAt(0).toLowerCase()}${day.slice(1)}`, timeInSaoPaulo(moment));
}

/** Original up to 25 MB on the phone; after shrinking, the server accepts up to 4 MB. */
export const MAX_ORIGINAL = 25 * 1024 * 1024;
export const PHOTO_SIDE = 2048;
export const THUMBNAIL_SIDE = 400;
export const JPEG_QUALITY = 0.82;
/** Photos uploaded at the same time; the rest wait in the queue. */
export const CONCURRENT_UPLOADS = 3;

export const REJECTION_REASONS = {
  tipo: T.rejected.notPhoto,
  grande: T.rejected.tooBig,
} as const;

/**
 * Checks the chosen file before shrinking. The type the phone reports is only a
 * first filter: the server checks by the bytes. iPhone HEIC is accepted, because the
 * browser that opens HEIC converts it to JPEG when shrinking.
 */
export function rejectionReason(file: { type: string; size: number }): string | undefined {
  const type = file.type.toLowerCase();
  const isImage = type === '' || type.startsWith('image/');
  if (!isImage || type === 'image/svg+xml' || type === 'image/gif') return REJECTION_REASONS.tipo;
  if (file.size > MAX_ORIGINAL) return REJECTION_REASONS.grande;
  return undefined;
}

/** Sides after shrinking: the larger one gets up to `side`, without enlarging. */
export function shrunkSides(width: number, height: number, side: number): { width: number; height: number } {
  const scale = Math.min(1, side / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/** "Enviando 2 de 5 fotos": `done` already went up, of `total` chosen in this batch. */
export function uploadText(done: number, total: number): string {
  return T.uploading(done, total);
}

/** "1 foto não enviou." / "2 fotos não enviaram." */
export function failuresText(n: number): string {
  return T.failed(n);
}

/** "2 arquivos não entraram" / "As outras 3 fotos estão sendo enviadas." */
export function rejectionsText(rejected: number, accepted: number): { title: string; detail: string } {
  const title = T.rejected.title(rejected);
  if (accepted === 0) return { title, detail: T.rejected.none };
  const detail = accepted === 1 ? T.rejected.one : T.rejected.others(accepted);
  return { title, detail };
}

/** What the file fields offer: the browser still checks by type, and the server by the bytes. */
export const ACCEPTED_TYPES = 'image/jpeg,image/png,image/webp,image/heic,image/heif';

/** Strip over the thumbnail while the photo goes up. */
export function itemBand(item: QueueItem): string {
  switch (item.state) {
    case 'fila':
      return T.strip.queued;
    case 'preparando':
      return T.strip.preparing;
    case 'enviando':
      return T.strip.sending(item.progress);
    case 'falhou':
      return T.strip.failed;
  }
}

/** Counter of "Fotos do dia" (#72): "4 de 10". */
export function dayCount(n: number): string {
  return T.dayCount(n, PHOTOS_PER_DAY);
}

/** Reason for the photos that went over the day's limit. */
export const FULL_DAY = T.dayFull(PHOTOS_PER_DAY);

/**
 * Of the chosen photos, how many fit in the day: the limit minus the ones already
 * in it and the ones still uploading.
 */
export function slotsOnDay(inDay: number, uploading: number): number {
  return Math.max(0, PHOTOS_PER_DAY - inDay - uploading);
}
