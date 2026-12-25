'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { requireSession } from '@/auth/require-session';
import { cadastrarNaEquipe, editarNaEquipe, porDeVoltaNaEquipe, tirarDaEquipe } from '@/domain/rules/crew';
import { dados } from '@/infra/data';
import {
  lerFormularioDaPessoa,
  MENSAGENS_DA_PESSOA,
  type ErrosDaPessoa,
} from '@/app/(app)/equipe/validation';
import { team as T } from '@/i18n/pt-BR/team';
import { lerOrigem, naEquipe } from './crew-helpers';

// Ações da equipe (#73). Mesmo padrão das outras features: requireSession(),
// zod, e só dados().naEmpresa(sessao, ...). A equipe é da empresa da sessão; a
// obra no formulário só serve para voltar à tela certa.

export interface EstadoDaPessoa {
  erro?: string;
  erros?: ErrosDaPessoa;
}

const idSchema = z.uuid();

function resumo(erros: ErrosDaPessoa): string {
  if (erros.nome === MENSAGENS_DA_PESSOA.nome && !erros.funcao && !erros.funcaoOutra)
    return MENSAGENS_DA_PESSOA.faltaNome;
  return T.errors.checkFields;
}

/** Nova pessoa (sem pessoaId) ou edição. depois=outra volta para "Nova pessoa". */
export async function salvarPessoa(_anterior: EstadoDaPessoa, form: FormData): Promise<EstadoDaPessoa> {
  const sessao = await requireSession();
  const obraId = idSchema.safeParse(form.get('obraId'));
  if (!obraId.success) return { erro: T.errors.noProject };
  const bruto = form.get('pessoaId');
  const pessoaId = typeof bruto === 'string' && bruto !== '' ? idSchema.safeParse(bruto) : undefined;
  if (pessoaId && !pessoaId.success) return { erro: T.errors.noPerson };
  const lido = lerFormularioDaPessoa(form);
  if (!lido.ok) return { erro: resumo(lido.erros), erros: lido.erros };

  const resultado = await dados().naEmpresa(sessao, (repos) =>
    pessoaId ? editarNaEquipe(repos, pessoaId.data, lido.pessoa) : cadastrarNaEquipe(repos, lido.pessoa),
  );
  switch (resultado.situacao) {
    case 'invalida':
      return { erro: T.errors.checkFields };
    case 'equipe_cheia':
      return { erro: T.errors.full };
    case 'sem_pessoa':
      return { erro: T.errors.noPerson };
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
  const sessao = await requireSession();
  const obraId = idSchema.safeParse(form.get('obraId'));
  const pessoaId = idSchema.safeParse(form.get('pessoaId'));
  if (!obraId.success || !pessoaId.success) return { erro: T.errors.noPerson };
  const tirada = await dados().naEmpresa(sessao, (repos) => tirarDaEquipe(repos, pessoaId.data));
  if (!tirada) return { erro: T.errors.noPerson };
  revalidatePath(`/obras/${obraId.data}`, 'layout');
  redirect(naEquipe(obraId.data, '', lerOrigem(form.get('de')), 'tirada'));
}

/** "Pôr de volta", na lista de quem está fora da equipe. */
export async function porDeVolta(_anterior: EstadoDaPessoa, form: FormData): Promise<EstadoDaPessoa> {
  const sessao = await requireSession();
  const obraId = idSchema.safeParse(form.get('obraId'));
  const pessoaId = idSchema.safeParse(form.get('pessoaId'));
  if (!obraId.success || !pessoaId.success) return { erro: T.errors.noPerson };
  const resultado = await dados().naEmpresa(sessao, (repos) => porDeVoltaNaEquipe(repos, pessoaId.data));
  if (resultado === 'equipe_cheia') return { erro: T.errors.full };
  if (resultado === 'sem_pessoa') return { erro: T.errors.noPerson };
  revalidatePath(`/obras/${obraId.data}`, 'layout');
  redirect(naEquipe(obraId.data, '', lerOrigem(form.get('de')), 'voltou'));
}
