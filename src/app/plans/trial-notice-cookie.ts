import 'server-only';
import { cookies } from 'next/headers';
import { dismissalValue, isDismissed, type TrialNoticeStage } from '@/domain/rules/trial-notice';

// Closing a trial notice is display state, not company data: it lives in a cookie on this
// device (issue 204, decision by the Architect). Value `<company id>:<stage>`, so the next
// stage shows again and another company on the same phone is not affected.

export const TRIAL_NOTICE_COOKIE = 'ob_trial_notice';
const THIRTY_DAYS = 30 * 24 * 60 * 60;

export async function trialNoticeDismissed(companyId: string, stage: TrialNoticeStage): Promise<boolean> {
  return isDismissed((await cookies()).get(TRIAL_NOTICE_COOKIE)?.value, companyId, stage);
}

export async function dismissTrialNotice(companyId: string, stage: TrialNoticeStage): Promise<void> {
  (await cookies()).set(TRIAL_NOTICE_COOKIE, dismissalValue(companyId, stage), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: THIRTY_DAYS,
  });
}
