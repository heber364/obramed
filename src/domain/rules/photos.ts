import type { FileStorage } from '../storage';
import type { Photo, Project, ImageType } from '../entities';
import type { CompanyRepositories, LoginAttemptsRepository } from '../repositories';
import { photoLimitPerProject, currentPlan } from './plans';

/** Photo already reduced on the phone. Vercel refuses a body above 4.5 MB. */
export const MAX_SIZE = 4 * 1024 * 1024;
/** Longest side of the thumbnail: the screen asks for 400 px; it accepts up to 512 px. */
export const MAX_THUMBNAIL_SIDE = 512;
/** Space per company (photo and thumbnail), confirmed by Héber. */
export const QUOTA_PER_COMPANY = 500 * 1024 * 1024;
/** Photos per person in each window. */
export const UPLOADS_PER_WINDOW = 60;
export const UPLOAD_WINDOW_MS = 10 * 60 * 1000;

/** Image already checked and cleaned (src/lib/images.ts). */
export interface ImagemConferida {
  type: ImageType;
  bytes: Uint8Array;
  width: number;
  height: number;
}

/** The diary does not go before this (the same floor as the database and the owner link). */
export const FIRST_DIARY_DAY = '2000-01-01';

export interface PhotoUpload {
  projectId: string;
  /** YYYY-MM-DD: the diary day open on the screen. Already validated as a date. */
  diaryDate: string;
  /** Today in São Paulo, YYYY-MM-DD. A photo does not go to a future day. */
  today: string;
  photo: ImagemConferida;
  thumbnail: ImagemConferida;
}

export type UploadResult =
  | { status: 'enviada'; photoRecord: Photo }
  | { status: 'sem_obra' }
  | { status: 'dia_invalido' }
  | { status: 'miniatura_invalida' }
  | { status: 'grande_demais' }
  | { status: 'cota_cheia' }
  /** Free with the project at the photo limit (#75). The ones already there stay. */
  | { status: 'limite_do_plano'; limit: number };

const activeProject = (project: Project | undefined): project is Project =>
  project !== undefined && project.archivedAt === null;

/** The day is valid for attaching a photo: between the diary floor and today. */
export function isValidPhotoDay(date: string, today: string): boolean {
  return date >= FIRST_DIARY_DAY && date <= today;
}

/**
 * Saves a photo on the active project. Order matters: it checks the project and
 * the quota in the database before writing to storage, so nothing goes to Blob
 * for nothing. If the database write fails after the Blob, the object is left
 * orphaned: only the key goes to the log, and the transaction undoes the rest.
 */
export async function uploadPhoto(
  repos: CompanyRepositories,
  storage: FileStorage,
  upload: PhotoUpload,
  newKey: () => string,
  notice: (message: string) => void = () => {},
  now: Date = new Date(),
): Promise<UploadResult> {
  const { photo: photo, thumbnail: thumbnail } = upload;
  if (
    thumbnail.width > MAX_THUMBNAIL_SIDE ||
    thumbnail.height > MAX_THUMBNAIL_SIDE ||
    thumbnail.width > photo.width ||
    thumbnail.height > photo.height
  )
    return { status: 'miniatura_invalida' };
  if (photo.bytes.length > MAX_SIZE || thumbnail.bytes.length > MAX_SIZE) return { status: 'grande_demais' };
  if (!isValidPhotoDay(upload.diaryDate, upload.today)) return { status: 'dia_invalido' };

  if (!activeProject(await repos.projects.find(upload.projectId))) return { status: 'sem_obra' };
  const limit = photoLimitPerProject(currentPlan(await repos.subscription.forCompany(), now));
  if (limit !== null && (await repos.photos.list(upload.projectId)).length >= limit)
    return { status: 'limite_do_plano', limit: limit };
  const used = await repos.photos.usedSpace();
  if (used + photo.bytes.length + thumbnail.bytes.length > QUOTA_PER_COMPANY) return { status: 'cota_cheia' };

  const key = newKey();
  const thumbnailKey = `${key}-m`;
  await storage.write(key, photo.bytes, photo.type);
  try {
    await storage.write(thumbnailKey, thumbnail.bytes, thumbnail.type);
    const photoRecord = await repos.photos.create({
      projectId: upload.projectId,
      key: key,
      thumbnailKey: thumbnailKey,
      type: photo.type,
      thumbnailType: thumbnail.type,
      size: photo.bytes.length,
      thumbnailSize: thumbnail.bytes.length,
      width: photo.width,
      height: photo.height,
      diaryDate: upload.diaryDate,
    });
    if (!photoRecord) throw new Error('obra sumiu durante o envio');
    return { status: 'enviada', photoRecord: photoRecord };
  } catch (error) {
    // Tries not to leave it orphaned; if even that fails, only the key goes to the log.
    for (const c of [key, thumbnailKey]) {
      await storage.delete(c).catch(() => notice(`foto órfã no armazenamento: ${c}`));
    }
    throw error;
  }
}

/**
 * Deletes the photo: marks it in the database (who deleted and when are kept) and
 * removes the objects. If deleting in storage fails, the photo no longer shows
 * anywhere; only the key goes to the log.
 */
export async function deletePhoto(
  repos: CompanyRepositories,
  storage: FileStorage,
  id: string,
  notice: (message: string) => void = () => {},
): Promise<boolean> {
  const photoRecord = await repos.photos.find(id);
  if (!photoRecord || !activeProject(await repos.projects.find(photoRecord.projectId))) return false;
  if (!(await repos.photos.delete(id))) return false;
  for (const c of [photoRecord.key, photoRecord.thumbnailKey]) {
    await storage.delete(c).catch(() => notice(`foto excluída ficou no armazenamento: ${c}`));
  }
  return true;
}

export type MoveDayResult = 'movida' | 'sem_foto' | 'dia_invalido';

/**
 * Attaches the photo to another diary day (#72). sem_foto: the photo does not
 * exist, belongs to another company, to another project or to an archived project
 * (the same answer).
 */
export async function movePhotoToDay(
  repos: CompanyRepositories,
  projectId: string,
  photoId: string,
  date: string,
  today: string,
): Promise<MoveDayResult> {
  if (!isValidPhotoDay(date, today)) return 'dia_invalido';
  const photoRecord = await repos.photos.find(photoId);
  if (photoRecord?.projectId !== projectId || !activeProject(await repos.projects.find(projectId)))
    return 'sem_foto';
  return (await repos.photos.moveToDay(photoId, date)) ? 'movida' : 'sem_foto';
}

/**
 * Project photo for the read route. A deleted photo, from another company or from
 * an archived project comes back as undefined. An archived project also hides the
 * photos, as it hides entries and diary.
 */
export async function photoToRead(
  repos: CompanyRepositories,
  id: string,
): Promise<Pick<Photo, 'key' | 'thumbnailKey' | 'type' | 'thumbnailType'> | undefined> {
  const photoRecord = await repos.photos.find(id);
  if (!photoRecord || !activeProject(await repos.projects.find(photoRecord.projectId))) return undefined;
  return photoRecord;
}

// Upload limit per person, using the same mechanism as the login limit: kept in
// the database to hold with several app instances.
const limitKey = (userId: string) => `envio-foto:${userId}`;

export async function canUploadPhoto(
  repo: LoginAttemptsRepository,
  userId: string,
  now: Date = new Date(),
): Promise<boolean> {
  const key = limitKey(userId);
  const count = await repo.countSince([key], new Date(now.getTime() - UPLOAD_WINDOW_MS));
  return (count[key] ?? 0) < UPLOADS_PER_WINDOW;
}

export async function countPhotoUpload(repo: LoginAttemptsRepository, userId: string): Promise<void> {
  await repo.record([limitKey(userId)]);
}

/** Photos the day form accepts (#72). The gallery does not have this limit. */
export const PHOTOS_PER_DAY = 10;

/**
 * On saving the day (#72): the photos shown on the form go to the saved day,
 * also when the person changed the date. A photo deleted midway, from another
 * project or from another company is skipped. Returns how many changed day or
 * were already on it.
 */
export async function attachPhotosToDay(
  repos: CompanyRepositories,
  projectId: string,
  photoIds: readonly string[],
  date: string,
  today: string,
): Promise<number> {
  let attached = 0;
  for (const id of new Set(photoIds)) {
    if ((await movePhotoToDay(repos, projectId, id, date, today)) === 'movida') attached++;
  }
  return attached;
}
