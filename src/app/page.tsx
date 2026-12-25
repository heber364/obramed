import { redirect } from 'next/navigation';
import { currentSession } from '@/auth/session';

export default async function Inicio() {
  const sessao = await currentSession();
  redirect(sessao ? '/obras' : '/entrar');
}
