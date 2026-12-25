'use server';

import { redirect } from 'next/navigation';
import { z } from 'zod';
import { requireSession } from '@/auth/require-session';
import { markListClosed, reopenList } from './dismissed';

const request = z.object({ obraId: z.string().uuid() });

/** ✕ button and "Close list": it disappears from the home screen and says where to see it again. */
export async function closeFirstSteps(form: FormData): Promise<void> {
  const session = await requireSession();
  await markListClosed(session.userId);
  const readOne = request.safeParse({ obraId: form.get('obraId') });
  redirect(readOne.success ? `/obras/${readOne.data.obraId}?passos=fechada` : '/obras');
}

/** Project data › First steps: the list returns to the top of Home. */
export async function reopenFirstSteps(form: FormData): Promise<void> {
  await requireSession();
  await reopenList();
  const readOne = request.safeParse({ obraId: form.get('obraId') });
  redirect(readOne.success ? `/obras/${readOne.data.obraId}` : '/obras');
}
