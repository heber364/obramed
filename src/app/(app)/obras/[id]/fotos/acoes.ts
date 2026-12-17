'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { exigirSessao } from '@/auth/exigir-sessao';
import { excluirFoto } from '@/dominio/regras/fotos';
import { armazenamento } from '@/infra/armazenamento';
import { dados } from '@/infra/dados';

// Apagar foto (#13): exigirSessao(), zod no id e dados().naEmpresa(). Foto de
// outra empresa, já apagada ou de obra arquivada dá a mesma resposta.

const idSchema = z.uuid();

export async function apagarFoto(obraId: string, fotoId: string): Promise<{ ok: boolean }> {
  const sessao = await exigirSessao();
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
