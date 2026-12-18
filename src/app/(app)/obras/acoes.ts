'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { exigirSessao } from '@/auth/exigir-sessao';
import { criarObraDentroDoLimite } from '@/dominio/regras/obras';
import { LimiteDoPlano } from '@/dominio/regras/planos';
import { arquivarObra as arquivarObraERevogarLink } from '@/dominio/regras/link-do-dono';
import { dados } from '@/infra/dados';
import { lerFormularioDeObra, type ErrosDeCampo } from './validacao';

// Padrão de toda ação: 1. exigirSessao()  2. validar com zod
// 3. ler/gravar só por dados().naEmpresa(sessao, ...). A empresa vem da sessão,
// nunca do formulário.

export interface EstadoDaObra {
  /** Mensagem geral, mostrada no topo do formulário. */
  erro?: string;
  /** Um erro por campo, para marcar o campo em vermelho. */
  erros?: ErrosDeCampo;
  /** O plano já tem uma obra ativa: a tela mostra qual. */
  limite?: { obraAtiva?: { id: string; nome: string } };
}

// Depois de gravar, cada ação redireciona: o redirect fica fora do naEmpresa,
// para a transação já ter terminado.

const idSchema = z.uuid();

function resumoDosErros(erros: ErrosDeCampo): string {
  const n = Object.keys(erros).length;
  return n === 1 ? 'Confira o campo em vermelho.' : `Confira os ${n} campos em vermelho.`;
}

export async function criarObra(_anterior: EstadoDaObra, form: FormData): Promise<EstadoDaObra> {
  const sessao = await exigirSessao();
  const lido = lerFormularioDeObra(form);
  if (!lido.ok) return { erro: resumoDosErros(lido.erros), erros: lido.erros };

  let resultado;
  try {
    resultado = await dados().naEmpresa(sessao, (repos) => criarObraDentroDoLimite(repos, lido.obra));
  } catch (erro) {
    // Outro pedido criou uma obra no mesmo instante e o banco segurou esta.
    if (erro instanceof LimiteDoPlano) return { limite: { obraAtiva: undefined } };
    throw erro;
  }
  if (!resultado.ok) return { limite: { obraAtiva: resultado.obraAtiva } };

  revalidatePath('/obras');
  redirect(`/obras/${resultado.obra.id}?criada=1`);
}

export async function alterarObra(_anterior: EstadoDaObra, form: FormData): Promise<EstadoDaObra> {
  const sessao = await exigirSessao();
  const id = idSchema.safeParse(form.get('id'));
  if (!id.success) return { erro: 'Essa obra não está mais aqui.' };
  const lido = lerFormularioDeObra(form);
  if (!lido.ok) return { erro: resumoDosErros(lido.erros), erros: lido.erros };

  const obra = await dados().naEmpresa(sessao, (repos) => repos.obras.alterar(id.data, lido.obra));
  if (!obra) return { erro: 'Essa obra não está mais aqui.' };

  revalidatePath('/obras');
  redirect(`/obras/${obra.id}/dados?salvos=1`);
}

export async function arquivarObra(_anterior: EstadoDaObra, form: FormData): Promise<EstadoDaObra> {
  const sessao = await exigirSessao();
  const id = idSchema.safeParse(form.get('id'));
  if (!id.success) return { erro: 'Essa obra não está mais aqui.' };

  const arquivou = await dados().naEmpresa(sessao, (repos) => arquivarObraERevogarLink(repos, id.data));
  if (!arquivou) return { erro: 'Essa obra não está mais aqui.' };

  revalidatePath('/obras');
  redirect('/obras?arquivada=1');
}
