import { redirect } from 'next/navigation';

// The old address of the subscribe screen: the single screen is now /plano/continuar (issue 203).
export default function SubscribePage() {
  redirect('/plano/continuar');
}
