'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { exigirSessao } from '@/auth/exigir-sessao';
import type { EstadoDoFormulario } from '@/auth/acoes';
import { comEmpresa } from '@/db/contexto';

const novaObraSchema = z.object({ nome: z.string().trim().min(1, 'Informe o nome da obra').max(200) });

// Exemplo do padrão que toda feature segue:
// 1. exigirSessao()  2. validar com zod  3. ler/gravar só dentro de comEmpresa().
// Repare que não passamos empresa_id: o banco preenche com a empresa da sessão.
export async function criarObra(_anterior: EstadoDoFormulario, form: FormData): Promise<EstadoDoFormulario> {
  const sessao = await exigirSessao();
  const dados = novaObraSchema.safeParse({ nome: form.get('nome') });
  if (!dados.success) return { erro: dados.error.issues[0]?.message ?? 'Dados inválidos.' };

  await comEmpresa(sessao, (trx) => trx.insertInto('obras').values({ nome: dados.data.nome }).execute());
  revalidatePath('/obras');
  return {};
}
