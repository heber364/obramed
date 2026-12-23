import 'server-only';
import { redirect } from 'next/navigation';
import { sessaoAtual, type Sessao } from './session';

// Chame no começo de toda página ou ação protegida, perto de onde os dados
// são lidos. Não confie só no layout: layouts não rodam de novo em toda navegação.
export async function exigirSessao(): Promise<Sessao> {
  const sessao = await sessaoAtual();
  if (!sessao) redirect('/entrar');
  return sessao;
}
