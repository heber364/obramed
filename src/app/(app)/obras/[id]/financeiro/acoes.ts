'use server';

import { revalidatePath } from 'next/cache';
import { redirect, RedirectType } from 'next/navigation';
import { z } from 'zod';
import { exigirSessao } from '@/auth/exigir-sessao';
import {
  alterarLancamentoDeObraAtiva,
  lancamentoDeObraAtiva,
  lancarNaObraAtiva,
  type ResultadoDoLancamento,
} from '@/dominio/regras/lancamentos';
import { dados } from '@/infra/dados';
import { mesDe } from '@/lib/datas';
import { lerFormularioDeLancamento, type ErrosDoLancamento } from '../lancar/validacao';

// Ações de receitas e despesas (issue #12). Mesmo padrão das obras:
// 1. exigirSessao()  2. validar com zod  3. ler/gravar só por
// dados().naEmpresa(sessao, ...). A empresa vem da sessão. O id da obra vem do
// formulário, mas o repositório só aceita obra da empresa da sessão.

export interface EstadoDoLancamento {
  /** Mensagem geral, no topo da tela. */
  erro?: string;
  /** Um erro por campo. */
  erros?: ErrosDoLancamento;
}

const idSchema = z.uuid();
const SUMIU = 'Esse lançamento não está mais aqui.';
const SEM_OBRA = 'Essa obra não está mais aqui.';
const ETAPA_SO_NO_PRO = 'Ligar a despesa a uma etapa é do plano Pro.';
const ETAPA_INVALIDA = 'Essa etapa não está mais na obra. Escolha outra.';

/** O estado de erro de um lançamento recusado pela regra (issue 105: etapa). */
function estadoDaRecusa(
  r: Exclude<ResultadoDoLancamento, { ok: true }>,
  semNada: string,
): EstadoDoLancamento {
  if (r.motivo === 'etapa_so_no_pro') return { erro: ETAPA_SO_NO_PRO, erros: { etapaId: ETAPA_SO_NO_PRO } };
  if (r.motivo === 'etapa_invalida') return { erro: ETAPA_INVALIDA, erros: { etapaId: ETAPA_INVALIDA } };
  return { erro: semNada };
}

function resumoDosErros(erros: ErrosDoLancamento): string {
  return Object.values(erros)[0] ?? 'Confira os dados.';
}

function atualizarTelas(obraId: string) {
  revalidatePath(`/obras/${obraId}`, 'layout');
}

export async function lancar(_anterior: EstadoDoLancamento, form: FormData): Promise<EstadoDoLancamento> {
  const sessao = await exigirSessao();
  const obraId = idSchema.safeParse(form.get('obraId'));
  if (!obraId.success) return { erro: SEM_OBRA };
  const lido = lerFormularioDeLancamento(form);
  if (!lido.ok) return { erro: resumoDosErros(lido.erros), erros: lido.erros };

  const resultado = await dados().naEmpresa(sessao, (repos) =>
    lancarNaObraAtiva(repos, { obraId: obraId.data, ...lido.lancamento }),
  );
  if (!resultado.ok) return estadoDaRecusa(resultado, SEM_OBRA);
  const { lancamento } = resultado;

  atualizarTelas(lancamento.obraId);
  // O aviso "Despesa de R$ … lançada." lê o valor do banco pelo id; a URL
  // não carrega valor nenhum.
  // replace: a tela salva entra no lugar do Lançar (página ou folha). Voltar
  // não reabre um lançamento já salvo.
  redirect(
    `/obras/${lancamento.obraId}/financeiro?mes=${mesDe(lancamento.data)}&lancado=${lancamento.id}`,
    RedirectType.replace,
  );
}

export async function alterarLancamento(
  _anterior: EstadoDoLancamento,
  form: FormData,
): Promise<EstadoDoLancamento> {
  const sessao = await exigirSessao();
  const id = idSchema.safeParse(form.get('id'));
  if (!id.success) return { erro: SUMIU };
  const lido = lerFormularioDeLancamento(form);
  if (!lido.ok) return { erro: resumoDosErros(lido.erros), erros: lido.erros };

  const resultado = await dados().naEmpresa(sessao, (repos) =>
    alterarLancamentoDeObraAtiva(repos, id.data, lido.lancamento),
  );
  if (!resultado.ok) return estadoDaRecusa(resultado, SUMIU);
  const alterado = resultado.lancamento;

  atualizarTelas(alterado.obraId);
  redirect(`/obras/${alterado.obraId}/financeiro/${alterado.id}?salvo=1`, RedirectType.replace);
}

/**
 * Exclui marcando quem e quando. O Desfazer do aviso de sucesso usa esta
 * mesma ação, com desfazer=1, e volta para a lista sem aviso de exclusão.
 */
export async function excluirLancamento(
  _anterior: EstadoDoLancamento,
  form: FormData,
): Promise<EstadoDoLancamento> {
  const sessao = await exigirSessao();
  const id = idSchema.safeParse(form.get('id'));
  if (!id.success) return { erro: SUMIU };
  const desfazer = form.get('desfazer') === '1';

  const excluido = await dados().naEmpresa(sessao, async (repos) => {
    const lancamento = await lancamentoDeObraAtiva(repos, id.data);
    if (!lancamento || !(await repos.lancamentos.excluir(lancamento.id))) return undefined;
    return lancamento;
  });
  if (!excluido) return { erro: SUMIU };

  atualizarTelas(excluido.obraId);
  const aviso = desfazer ? 'desfeito=1' : 'excluido=1';
  redirect(`/obras/${excluido.obraId}/financeiro?mes=${mesDe(excluido.data)}&${aviso}`);
}

/** O Desfazer do aviso de sucesso: a mesma exclusão, chamada direto do formulário. */
export async function desfazerLancamento(form: FormData): Promise<void> {
  form.set('desfazer', '1');
  await excluirLancamento({}, form);
}
