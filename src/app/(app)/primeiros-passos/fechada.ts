import 'server-only';
import { cookies } from 'next/headers';

// Fechar a lista vale para a pessoa neste aparelho (#77: "guardar no aparelho,
// sem migração"). O cookie guarda o id de quem fechou: outra pessoa que entrar
// no mesmo celular ainda vê a lista dela. Não leva dado pessoal.

export const COOKIE_DOS_PASSOS = 'obramed_passos_fechados';
const UM_ANO = 365 * 24 * 60 * 60;

export async function listaFechada(usuarioId: string): Promise<boolean> {
  return (await cookies()).get(COOKIE_DOS_PASSOS)?.value === usuarioId;
}

export async function marcarListaFechada(usuarioId: string): Promise<void> {
  (await cookies()).set(COOKIE_DOS_PASSOS, usuarioId, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: UM_ANO,
  });
}

export async function reabrirLista(): Promise<void> {
  (await cookies()).delete(COOKIE_DOS_PASSOS);
}
