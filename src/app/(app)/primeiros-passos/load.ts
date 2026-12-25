import 'server-only';
import { requireSession } from '@/auth/require-session';
import { readFirstSteps, type FirstSteps } from '@/domain/rules/first-steps';
import { data } from '@/infra/data';
import { closedList } from './dismissed';

/** The first steps of the session company; null when the person closed the list on this device. */
export async function loadFirstSteps(): Promise<FirstSteps | null> {
  const session = await requireSession();
  if (await closedList(session.userId)) return null;
  return data().forCompany(session, (repos) => readFirstSteps(repos));
}
