'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { requireSession } from '@/auth/require-session';
import { excluirFoto } from '@/domain/rules/photos';
import { armazenamento } from '@/infra/storage';
import { dados } from '@/infra/data';

// Apagar foto (#13): requireSession(), zod no id e dados().naEmpresa(). Foto de
// outra empresa, já apagada ou de obra arquivada dá a mesma resposta.

const idSchema = z.uuid();

export async function apagarFoto(obraId: string, fotoId: string): Promise<{ ok: boolean }> {
  const sessao = await requireSession();
  const obra = idSchema.safeParse(obraId);
  const foto = idSchema.safeParse(fotoId);
  const loja = armazenamento();
  if (!obra.success || !foto.success || !loja) return { ok: false };
  const apagou = await dados().naEmpresa(sessao, async (repos) => {
    const arquivo = await repos.arquivos.buscar(foto.data);
    if (arquivo?.obraId !== obra.data) return false;
    return excluirFoto(repos, loja, foto.data, (m) => console.warn(m));
  });
  if (apagou) revalidatePath(`/obras/${obra.data}`, 'layout');
  return { ok: apagou };
}
