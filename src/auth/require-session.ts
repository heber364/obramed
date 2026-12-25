import 'server-only';
import { redirect } from 'next/navigation';
import { currentSession, type Sessao } from './session';

// Call at the start of every protected page or action, close to where the data
// is read. Do not rely on the layout alone: layouts do not rerun on every navigation.
export async function requireSession(): Promise<Sessao> {
  const session = await currentSession();
  if (!session) redirect('/entrar');
  return session;
}
