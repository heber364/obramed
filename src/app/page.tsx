import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { currentSession } from '@/auth/session';
import { landing } from '@/i18n/pt-BR/landing';
import { Landing } from './landing/landing';
import { landingFigures } from './landing/landing-figures';

const seo = landing(landingFigures()).seo;

export const metadata: Metadata = { title: seo.title, description: seo.description };

// Signed in: straight to the projects. Signed out: the public landing page.
export default async function Home() {
  const session = await currentSession();
  if (session) redirect('/obras');
  return <Landing />;
}
