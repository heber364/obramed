'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { exigirSessao } from '@/auth/exigir-sessao';
import {
  cadastrarNaEquipe,
  editarNaEquipe,
  porDeVoltaNaEquipe,
  tirarDaEquipe,
} from '@/dominio/regras/equipe';
import { dados } from '@/infra/dados';
import { lerFormularioDaPessoa, MENSAGENS_DA_PESSOA, type ErrosDaPessoa } from '@/app/(app)/equipe/validacao';
import { lerOrigem, naEquipe, TEXTOS_DA_EQUIPE } from './textos';

// Ações da equipe (#73). Mesmo padrão das outras features: exigirSessao(),
// zod, e só dados().naEmpresa(sessao, ...). A equipe é da empresa da sessão; a
// obra no formulário só serve para voltar à tela certa.

export interface EstadoDaPessoa {
  erro?: string;
  erros?: ErrosDaPessoa;
}

const idSchema = z.uuid();
const SEM_OBRA = 'Essa obra não está mais aqui.';

function resumo(erros: ErrosDaPessoa): string {
  if (erros.nome === MENSAGENS_DA_PESSOA.nome && !erros.funcao && !erros.funcaoOutra)
    return MENSAGENS_DA_PESSOA.faltaNome;
  return 'Confira os campos marcados.';
}

/** Nova pessoa (sem pessoaId) ou edição. depois=outra volta para "Nova pessoa". */
export async function salvarPessoa(_anterior: EstadoDaPessoa, form: FormData): Promise<EstadoDaPessoa> {
  const sessao = await exigirSessao();
  const obraId = idSchema.safeParse(form.get('obraId'));
  if (!obraId.success) return { erro: SEM_OBRA };
  const bruto = form.get('pessoaId');
  const pessoaId = typeof bruto === 'string' && bruto !== '' ? idSchema.safeParse(bruto) : undefined;
  if (pessoaId && !pessoaId.success) return { erro: TEXTOS_DA_EQUIPE.semPessoa };
  const lido = lerFormularioDaPessoa(form);
  if (!lido.ok) return { erro: resumo(lido.erros), erros: lido.erros };

  const resultado = await dados().naEmpresa(sessao, (repos) =>
    pessoaId ? editarNaEquipe(repos, pessoaId.data, lido.pessoa) : cadastrarNaEquipe(repos, lido.pessoa),
  );
  switch (resultado.situacao) {
    case 'invalida':
      return { erro: 'Confira os campos marcados.' };
    case 'equipe_cheia':
      return { erro: TEXTOS_DA_EQUIPE.equipeCheia };
    case 'sem_pessoa':
      return { erro: TEXTOS_DA_EQUIPE.semPessoa };
    case 'salva': {
      const de = lerOrigem(form.get('de'));
      revalidatePath(`/obras/${obraId.data}`, 'layout');
      if (!pessoaId && form.get('depois') === 'outra') redirect(naEquipe(obraId.data, '/nova', de, 'outra'));
      redirect(naEquipe(obraId.data, '', de, 'salva'));
    }
  }
}

/** "Tirar da equipe": arquiva. Os dias antigos continuam com a pessoa. */
export async function tirarPessoa(_anterior: EstadoDaPessoa, form: FormData): Promise<EstadoDaPessoa> {
  const sessao = await exigirSessao();
  const obraId = idSchema.safeParse(form.get('obraId'));
  const pessoaId = idSchema.safeParse(form.get('pessoaId'));
  if (!obraId.success || !pessoaId.success) return { erro: TEXTOS_DA_EQUIPE.semPessoa };
  const tirada = await dados().naEmpresa(sessao, (repos) => tirarDaEquipe(repos, pessoaId.data));
  if (!tirada) return { erro: TEXTOS_DA_EQUIPE.semPessoa };
  revalidatePath(`/obras/${obraId.data}`, 'layout');
  redirect(naEquipe(obraId.data, '', lerOrigem(form.get('de')), 'tirada'));
}

/** "Pôr de volta", na lista de quem está fora da equipe. */
export async function porDeVolta(_anterior: EstadoDaPessoa, form: FormData): Promise<EstadoDaPessoa> {
  const sessao = await exigirSessao();
  const obraId = idSchema.safeParse(form.get('obraId'));
  const pessoaId = idSchema.safeParse(form.get('pessoaId'));
  if (!obraId.success || !pessoaId.success) return { erro: TEXTOS_DA_EQUIPE.semPessoa };
  const resultado = await dados().naEmpresa(sessao, (repos) => porDeVoltaNaEquipe(repos, pessoaId.data));
  if (resultado === 'equipe_cheia') return { erro: TEXTOS_DA_EQUIPE.equipeCheia };
  if (resultado === 'sem_pessoa') return { erro: TEXTOS_DA_EQUIPE.semPessoa };
  revalidatePath(`/obras/${obraId.data}`, 'layout');
  redirect(naEquipe(obraId.data, '', lerOrigem(form.get('de')), 'voltou'));
}
