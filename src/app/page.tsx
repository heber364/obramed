import { redirect } from 'next/navigation';
import { sessaoAtual } from '@/auth/session';

export default async function Inicio() {
  const sessao = await sessaoAtual();
  redirect(sessao ? '/obras' : '/entrar');
}
