import 'server-only';
import { cookies } from 'next/headers';
import { emailSchema } from './validation';

// The email of the reset in progress travels in a short cookie, not in the URL (issue 212:
// nothing from the email in the URL). Only the server reads it; the page JavaScript cannot.
export const RESET_COOKIE = 'obramed_reset';
const MAX_AGE_SECONDS = 15 * 60;

export async function writeResetEmail(email: string): Promise<void> {
  (await cookies()).set(RESET_COOKIE, email, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/esqueci-a-senha',
    maxAge: MAX_AGE_SECONDS,
  });
}

export async function readResetEmail(): Promise<string | undefined> {
  const value = (await cookies()).get(RESET_COOKIE)?.value;
  const parsed = emailSchema.safeParse(value);
  return parsed.success ? parsed.data : undefined;
}

export async function clearResetEmail(): Promise<void> {
  (await cookies()).delete({ name: RESET_COOKIE, path: '/esqueci-a-senha' });
}
