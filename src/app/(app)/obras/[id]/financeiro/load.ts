import 'server-only';
import { notFound } from 'next/navigation';
import { requireSession } from '@/auth/require-session';
import type { Category, Entry, Project, EntryType } from '@/domain/entities';
import { isCategoryOfType, isEntryType, summarizeTotals, type Summary } from '@/domain/rules/entries';
import { dados } from '@/infra/data';
import { monthBounds } from '@/lib/dates';

export interface Filtro {
  tipo: EntryType;
  categoria: Category;
}

/** "despesa.material" → filtro; qualquer outra coisa → sem filtro. */
export function lerFiltro(texto: string | undefined): Filtro | undefined {
  const [tipo, categoria] = (texto ?? '').split('.');
  if (!isEntryType(tipo) || !isCategoryOfType(tipo, categoria)) return undefined;
  return { tipo, categoria };
}

export function textoDoFiltro(f: Filtro): string {
  return `${f.tipo}.${f.categoria}`;
}

export interface TelaDoDinheiro {
  obra: Project;
  resumo: Summary;
  lancamentos: Entry[];
  /** Soma da lista quando há filtro. */
  totalDoFiltroCentavos: number;
  lancado: Entry | undefined;
}

/** Tudo o que a lista do mês mostra, numa transação só e da empresa da sessão. */
export async function carregarDinheiro(
  obraId: string,
  mes: string,
  filtro: Filtro | undefined,
  lancadoId: string | undefined,
): Promise<TelaDoDinheiro> {
  const sessao = await requireSession();
  const tela = await dados().forCompany(sessao, async (repos) => {
    const obra = await repos.projects.find(obraId);
    if (!obra || obra.archivedAt) return undefined;
    const periodo = { projectId: obra.id, ...monthBounds(mes) };
    const totais = await repos.entries.totalsByCategory(periodo);
    const lancamentos = await repos.entries.list({
      ...periodo,
      ...(filtro && { type: filtro.tipo, category: filtro.categoria }),
    });
    const lancado = lancadoId ? await repos.entries.find(lancadoId) : undefined;
    return {
      obra,
      resumo: summarizeTotals(totais),
      lancamentos,
      totalDoFiltroCentavos: lancamentos.reduce((soma, l) => soma + l.amountCents, 0),
      lancado: lancado?.projectId === obra.id ? lancado : undefined,
    };
  });
  if (!tela) notFound();
  return tela;
}

/**
 * Um lançamento da obra ativa, da empresa da sessão. Id inválido, de outra
 * empresa, excluído ou de outra obra dão a mesma tela "não está mais aqui".
 */
export async function carregarLancamento(
  obraId: string,
  lancamentoId: string,
): Promise<{ obra: Project; lancamento: Entry }> {
  const sessao = await requireSession();
  const achado = await dados().forCompany(sessao, async (repos) => {
    const obra = await repos.projects.find(obraId);
    if (!obra || obra.archivedAt) return undefined;
    const lancamento = await repos.entries.find(lancamentoId);
    if (!lancamento || lancamento.projectId !== obra.id) return undefined;
    return { obra, lancamento };
  });
  if (!achado) notFound();
  return achado;
}
