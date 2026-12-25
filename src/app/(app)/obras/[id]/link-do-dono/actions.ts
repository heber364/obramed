'use server';

import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import { z } from 'zod';
import { requireSession } from '@/auth/require-session';
import { generateLinkToken, hashLinkToken } from '@/auth/token';
import { VALIDADES, gerarLinkDoDono } from '@/domain/rules/owner-link';
import { dados } from '@/infra/data';
import { origemDoPedido, type LinkDaTela } from './link-helpers';

// Link do dono (#15): requireSession(), zod e dados().naEmpresa(). Obra de outra
// empresa, arquivada ou id inválido dão a mesma falha. O token só existe aqui
// e na resposta para o engenheiro; o banco guarda o hash.

const gerarSchema = z.object({
  obraId: z.uuid(),
  validade: z.enum(VALIDADES),
});

export type RespostaDoGerar = { ok: true; url: string; link: LinkDaTela } | { ok: false };

export async function gerarLink(form: FormData): Promise<RespostaDoGerar> {
  const sessao = await requireSession();
  const pedido = gerarSchema.safeParse({ obraId: form.get('obraId'), validade: form.get('validade') });
  if (!pedido.success) return { ok: false };
  const h = await headers();
  const origem = origemDoPedido(h.get('x-forwarded-host') ?? h.get('host'), h.get('x-forwarded-proto'));
  if (!origem) return { ok: false };

  const token = generateLinkToken();
  const link = await dados().naEmpresa(sessao, (repos) =>
    gerarLinkDoDono(repos, pedido.data.obraId, hashLinkToken(token), pedido.data.validade),
  );
  if (!link) return { ok: false };
  revalidatePath(`/obras/${pedido.data.obraId}`, 'layout');
  return {
    ok: true,
    url: `${origem}/d/${token}`,
    link: {
      valeAte: link.valeAte.toISOString(),
      criadoEm: link.criadoEm.toISOString(),
      criadoPorNome: link.criadoPorNome,
    },
  };
}

const obraSchema = z.uuid();

export async function revogarLink(obraId: string): Promise<{ ok: boolean }> {
  const sessao = await requireSession();
  const id = obraSchema.safeParse(obraId);
  if (!id.success) return { ok: false };
  const revogou = await dados().naEmpresa(sessao, async (repos) => {
    const obra = await repos.obras.buscar(id.data);
    if (!obra || obra.arquivadaEm) return false;
    return repos.linksDoDono.revogar(id.data);
  });
  if (revogou) revalidatePath(`/obras/${id.data}`, 'layout');
  return { ok: revogou };
}
