'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { requireSession } from '@/auth/require-session';
import { createProjectWithinLimit } from '@/domain/rules/projects';
import { PlanLimit } from '@/domain/rules/plans';
import { archiveProject as arquivarObraERevogarLink } from '@/domain/rules/owner-link';
import { dados } from '@/infra/data';
import { projects } from '@/i18n/pt-BR/projects';
import { lerFormularioDeObra, type ErrosDeCampo } from './validation';

const T = projects.actions;

// Padrão de toda ação: 1. requireSession()  2. validar com zod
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

/** Os campos do formulário (em português) viram os campos do domínio. */
function paraODominio(o: {
  nome: string;
  inicio: string;
  endereco: string | null;
  valorPrevistoCentavos: number | null;
}) {
  return {
    name: o.nome,
    startDate: o.inicio,
    address: o.endereco,
    plannedValueCents: o.valorPrevistoCentavos,
  };
}

function resumoDosErros(erros: ErrosDeCampo): string {
  const n = Object.keys(erros).length;
  return n === 1 ? T.checkRedField : T.checkRedFields(n);
}

export async function criarObra(_anterior: EstadoDaObra, form: FormData): Promise<EstadoDaObra> {
  const sessao = await requireSession();
  const lido = lerFormularioDeObra(form);
  if (!lido.ok) return { erro: resumoDosErros(lido.erros), erros: lido.erros };

  let resultado;
  try {
    resultado = await dados().forCompany(sessao, (repos) =>
      createProjectWithinLimit(repos, paraODominio(lido.obra)),
    );
  } catch (erro) {
    // Outro pedido criou uma obra no mesmo instante e o banco segurou esta.
    if (erro instanceof PlanLimit) return { limite: { obraAtiva: undefined } };
    throw erro;
  }
  if (!resultado.ok) {
    const ativa = resultado.activeProject;
    return { limite: { obraAtiva: ativa && { id: ativa.id, nome: ativa.name } } };
  }

  revalidatePath('/obras');
  redirect(`/obras/${resultado.project.id}?criada=1`);
}

export async function alterarObra(_anterior: EstadoDaObra, form: FormData): Promise<EstadoDaObra> {
  const sessao = await requireSession();
  const id = idSchema.safeParse(form.get('id'));
  if (!id.success) return { erro: T.notFound };
  const lido = lerFormularioDeObra(form);
  if (!lido.ok) return { erro: resumoDosErros(lido.erros), erros: lido.erros };

  const obra = await dados().forCompany(sessao, (repos) =>
    repos.projects.update(id.data, paraODominio(lido.obra)),
  );
  if (!obra) return { erro: T.notFound };

  revalidatePath('/obras');
  redirect(`/obras/${obra.id}/dados?salvos=1`);
}

export async function arquivarObra(_anterior: EstadoDaObra, form: FormData): Promise<EstadoDaObra> {
  const sessao = await requireSession();
  const id = idSchema.safeParse(form.get('id'));
  if (!id.success) return { erro: T.notFound };

  const arquivou = await dados().forCompany(sessao, (repos) => arquivarObraERevogarLink(repos, id.data));
  if (!arquivou) return { erro: T.notFound };

  revalidatePath('/obras');
  redirect('/obras?arquivada=1');
}
