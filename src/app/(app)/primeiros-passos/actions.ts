'use server';

import { redirect } from 'next/navigation';
import { z } from 'zod';
import { requireSession } from '@/auth/require-session';
import { marcarListaFechada, reabrirLista } from './dismissed';

const pedido = z.object({ obraId: z.string().uuid() });

/** Botão ✕ e "Fechar lista": some da tela inicial e avisa onde ver de novo. */
export async function fecharPrimeirosPassos(form: FormData): Promise<void> {
  const sessao = await requireSession();
  await marcarListaFechada(sessao.usuarioId);
  const lido = pedido.safeParse({ obraId: form.get('obraId') });
  redirect(lido.success ? `/obras/${lido.data.obraId}?passos=fechada` : '/obras');
}

/** Dados da obra › Primeiros passos: a lista volta ao topo do Início. */
export async function reabrirPrimeirosPassos(form: FormData): Promise<void> {
  await requireSession();
  await reabrirLista();
  const lido = pedido.safeParse({ obraId: form.get('obraId') });
  redirect(lido.success ? `/obras/${lido.data.obraId}` : '/obras');
}
