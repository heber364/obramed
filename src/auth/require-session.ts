import 'server-only';
import { redirect } from 'next/navigation';
import { data } from '@/infra/data';
import { env } from '@/lib/env';
import { currentSession, type Sessao } from './session';

// Call at the start of every protected page or action, close to where the data
// is read. Do not rely on the layout alone: layouts do not rerun on every navigation.
//
// With EMAIL_VERIFICATION_REQUIRED on (issue 211), a session whose email is not
// confirmed yet does not reach company data: it goes to /confirmar-email.
export async function requireSession(): Promise<Sessao> {
  const session = await currentSession();
  if (!session) redirect('/entrar');
  if (env.EMAIL_VERIFICATION_REQUIRED) {
    const user = await data().users.findById(session.userId);
    if (!user?.emailVerifiedAt) redirect('/confirmar-email');
  }
  return session;
}
