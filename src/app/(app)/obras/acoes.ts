'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { exigirSessao } from '@/auth/exigir-sessao';
import type { EstadoDoFormulario } from '@/auth/acoes';
import { dados } from '@/infra/dados';

const novaObraSchema = z.object({ nome: z.string().trim().min(1, 'Informe o nome da obra').max(200) });

// Exemplo do padrão que toda feature segue:
// 1. exigirSessao()  2. validar com zod  3. ler/gravar só por dados().naEmpresa(sessao, ...).
// A empresa vem da sessão, nunca do formulário.
export async function criarObra(_anterior: EstadoDoFormulario, form: FormData): Promise<EstadoDoFormulario> {
  const sessao = await exigirSessao();
  const entrada = novaObraSchema.safeParse({ nome: form.get('nome') });
  if (!entrada.success) return { erro: entrada.error.issues[0]?.message ?? 'Dados inválidos.' };

  await dados().naEmpresa(sessao, (repos) => repos.obras.criar({ nome: entrada.data.nome }));
  revalidatePath('/obras');
  return {};
}
