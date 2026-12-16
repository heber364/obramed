import { redirect } from 'next/navigation';
import { sessaoAtual } from '@/auth/sessao';

export default async function Inicio() {
  const sessao = await sessaoAtual();
  redirect(sessao ? '/obras' : '/entrar');
}
