'use server';

import { cookies } from 'next/headers';
import { z } from 'zod';
import { requireSession } from '@/auth/require-session';
import { TRIAL_NOTICE_STAGES, dismissalValue } from '@/domain/rules/trial-notice';

export const TRIAL_NOTICE_COOKIE = 'ob_trial_notice';
const THIRTY_DAYS = 30 * 24 * 60 * 60;

const request = z.object({ stage: z.enum(TRIAL_NOTICE_STAGES) });

/**
 * Closes the trial notice on this device. It is display state, not company data: a cookie with the company
 * and the stage, so the next stage shows again and another company on the same phone is not affected.
 */
export async function dismissTrialNotice(form: FormData): Promise<void> {
  const session = await requireSession();
  const readOne = request.safeParse({ stage: form.get('stage') });
  if (!readOne.success) return;
  (await cookies()).set(TRIAL_NOTICE_COOKIE, dismissalValue(session.companyId, readOne.data.stage), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: THIRTY_DAYS,
  });
}
