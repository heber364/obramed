'use server';

import { redirect } from 'next/navigation';
import { z } from 'zod';
import { requireSession } from '@/auth/require-session';
import { TRIAL_NOTICE_STAGES } from '@/domain/rules/trial-notice';
import { dismissTrialNotice } from './trial-notice-cookie';

const request = z.object({
  stage: z.enum(TRIAL_NOTICE_STAGES),
  obraId: z.string().uuid().optional().catch(undefined),
});

/** ✕ on a trial notice: hides this stage on this device and goes back to the project Home. */
export async function closeTrialNotice(form: FormData): Promise<void> {
  const session = await requireSession();
  const read = request.safeParse({
    stage: form.get('stage'),
    obraId: form.get('obraId') ?? undefined,
  });
  if (!read.success) redirect('/obras');
  await dismissTrialNotice(session.companyId, read.data.stage);
  redirect(read.data.obraId ? `/obras/${read.data.obraId}` : '/obras');
}
