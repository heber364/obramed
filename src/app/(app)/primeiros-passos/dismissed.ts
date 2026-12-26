import 'server-only';
import { cookies } from 'next/headers';

// Closing the list applies to the person on this device (issue 77: "keep on the device,
// no migration"). The cookie stores the id of whoever closed it: another person who signs
// in on the same phone still sees their own list. It carries no personal data.

export const STEPS_COOKIE = 'obramed_passos_fechados';
const ONE_YEAR = 365 * 24 * 60 * 60;

export async function closedList(userIdValue: string): Promise<boolean> {
  return (await cookies()).get(STEPS_COOKIE)?.value === userIdValue;
}

export async function markListClosed(userIdValue: string): Promise<void> {
  (await cookies()).set(STEPS_COOKIE, userIdValue, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: ONE_YEAR,
  });
}

export async function reopenList(): Promise<void> {
  (await cookies()).delete(STEPS_COOKIE);
}
