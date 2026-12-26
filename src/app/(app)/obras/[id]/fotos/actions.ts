'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { requireSession } from '@/auth/require-session';
import { deletePhoto } from '@/domain/rules/photos';
import { storage } from '@/infra/storage';
import { data } from '@/infra/data';

// Delete photo (#13): requireSession(), zod on the id and data().forCompany(). A photo of
// another company, already deleted or of an archived project gives the same answer.

const idSchema = z.uuid();

export async function removePhoto(projectId: string, photoId: string): Promise<{ ok: boolean }> {
  const session = await requireSession();
  const project = idSchema.safeParse(projectId);
  const photo = idSchema.safeParse(photoId);
  const store = storage();
  if (!project.success || !photo.success || !store) return { ok: false };
  const deleted = await data().forCompany(session, async (repos) => {
    const file = await repos.photos.find(photo.data);
    if (file?.projectId !== project.data) return false;
    return deletePhoto(repos, store, photo.data, (m) => console.warn(m));
  });
  if (deleted) revalidatePath(`/obras/${project.data}`, 'layout');
  return { ok: deleted };
}
