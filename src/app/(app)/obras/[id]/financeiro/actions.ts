'use server';

import { revalidatePath } from 'next/cache';
import { redirect, RedirectType } from 'next/navigation';
import { z } from 'zod';
import { requireSession } from '@/auth/require-session';
import {
  updateEntryOfActiveProject,
  entryOfActiveProject,
  postToActiveProject,
  type EntryResult,
} from '@/domain/rules/entries';
import { dados } from '@/infra/data';
import { monthOf } from '@/lib/dates';
import { lerFormularioDeLancamento, type ErrosDoLancamento, type LancamentoLido } from '../lancar/validation';
import { money as T } from '@/i18n/pt-BR/money';

// Ações de receitas e despesas (issue #12). Mesmo padrão das obras:
// 1. requireSession()  2. validar com zod  3. ler/gravar só por
// dados().naEmpresa(sessao, ...). A empresa vem da sessão. O id da obra vem do
// formulário, mas o repositório só aceita obra da empresa da sessão.

export interface EstadoDoLancamento {
  /** Mensagem geral, no topo da tela. */
  erro?: string;
  /** Um erro por campo. */
  erros?: ErrosDoLancamento;
}

const idSchema = z.uuid();
const SUMIU = T.errors.entryGone;
const SEM_OBRA = T.errors.projectGone;
const ETAPA_SO_NO_PRO = T.errors.stageProOnly;
const ETAPA_INVALIDA = T.errors.stageInvalid;

/** O estado de erro de um lançamento recusado pela regra (issue 105: etapa). */
function estadoDaRecusa(r: Exclude<EntryResult, { ok: true }>, semNada: string): EstadoDoLancamento {
  if (r.reason === 'etapa_so_no_pro') return { erro: ETAPA_SO_NO_PRO, erros: { etapaId: ETAPA_SO_NO_PRO } };
  if (r.reason === 'etapa_invalida') return { erro: ETAPA_INVALIDA, erros: { etapaId: ETAPA_INVALIDA } };
  return { erro: semNada };
}

function resumoDosErros(erros: ErrosDoLancamento): string {
  return Object.values(erros)[0] ?? T.errors.checkData;
}

/** Os campos do formulário (em português) viram os campos do domínio. */
function paraODominio(l: LancamentoLido) {
  return {
    type: l.tipo,
    category: l.categoria,
    amountCents: l.valorCentavos,
    date: l.data,
    description: l.descricao,
    ...(l.etapaId !== undefined && { stageId: l.etapaId }),
  };
}

function atualizarTelas(obraId: string) {
  revalidatePath(`/obras/${obraId}`, 'layout');
}

export async function lancar(_anterior: EstadoDoLancamento, form: FormData): Promise<EstadoDoLancamento> {
  const sessao = await requireSession();
  const obraId = idSchema.safeParse(form.get('obraId'));
  if (!obraId.success) return { erro: SEM_OBRA };
  const lido = lerFormularioDeLancamento(form);
  if (!lido.ok) return { erro: resumoDosErros(lido.erros), erros: lido.erros };

  const resultado = await dados().forCompany(sessao, (repos) =>
    postToActiveProject(repos, { projectId: obraId.data, ...paraODominio(lido.lancamento) }),
  );
  if (!resultado.ok) return estadoDaRecusa(resultado, SEM_OBRA);
  const { entry: lancamento } = resultado;

  atualizarTelas(lancamento.projectId);
  // O aviso "Despesa de R$ … lançada." lê o valor do banco pelo id; a URL
  // não carrega valor nenhum.
  // replace: a tela salva entra no lugar do Lançar (página ou folha). Voltar
  // não reabre um lançamento já salvo.
  redirect(
    `/obras/${lancamento.projectId}/financeiro?mes=${monthOf(lancamento.date)}&lancado=${lancamento.id}`,
    RedirectType.replace,
  );
}

export async function alterarLancamento(
  _anterior: EstadoDoLancamento,
  form: FormData,
): Promise<EstadoDoLancamento> {
  const sessao = await requireSession();
  const id = idSchema.safeParse(form.get('id'));
  if (!id.success) return { erro: SUMIU };
  const lido = lerFormularioDeLancamento(form);
  if (!lido.ok) return { erro: resumoDosErros(lido.erros), erros: lido.erros };

  const resultado = await dados().forCompany(sessao, (repos) =>
    updateEntryOfActiveProject(repos, id.data, paraODominio(lido.lancamento)),
  );
  if (!resultado.ok) return estadoDaRecusa(resultado, SUMIU);
  const alterado = resultado.entry;

  atualizarTelas(alterado.projectId);
  redirect(`/obras/${alterado.projectId}/financeiro/${alterado.id}?salvo=1`, RedirectType.replace);
}

/**
 * Exclui marcando quem e quando. O Desfazer do aviso de sucesso usa esta
 * mesma ação, com desfazer=1, e volta para a lista sem aviso de exclusão.
 */
export async function excluirLancamento(
  _anterior: EstadoDoLancamento,
  form: FormData,
): Promise<EstadoDoLancamento> {
  const sessao = await requireSession();
  const id = idSchema.safeParse(form.get('id'));
  if (!id.success) return { erro: SUMIU };
  const desfazer = form.get('desfazer') === '1';

  const excluido = await dados().forCompany(sessao, async (repos) => {
    const lancamento = await entryOfActiveProject(repos, id.data);
    if (!lancamento || !(await repos.entries.delete(lancamento.id))) return undefined;
    return lancamento;
  });
  if (!excluido) return { erro: SUMIU };

  atualizarTelas(excluido.projectId);
  const aviso = desfazer ? 'desfeito=1' : 'excluido=1';
  redirect(`/obras/${excluido.projectId}/financeiro?mes=${monthOf(excluido.date)}&${aviso}`);
}

/** O Desfazer do aviso de sucesso: a mesma exclusão, chamada direto do formulário. */
export async function desfazerLancamento(form: FormData): Promise<void> {
  form.set('desfazer', '1');
  await excluirLancamento({}, form);
}
