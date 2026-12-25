import 'server-only';
import { redirect } from 'next/navigation';
import type { Category, Entry, Project, EntryType } from '@/domain/entities';
import { isCategoryOfType, isEntryType, categoryLabel } from '@/domain/rules/entries';
import { todayInSaoPaulo } from '@/lib/dates';
import { buscarObraAtiva } from '../find-project';
import { carregarLancamento } from '../financeiro/load';
import { carregarCampoDaEtapa } from './valor/load-stage';
import type { PropsDoFormularioDeValor } from './valor/amount-form';

// Dados das três telas do Lançar (categoria, valor e edição). As mesmas telas
// abrem como página própria (link salvo, recarregar) e como folha na própria
// tela (issue 117); as duas versões leem daqui. Quem chama confere a obra
// editável com exigirObraEditavel.

export interface DadosDaEscolha {
  obra: Project;
  lancamento?: Entry;
  /** Tela que recebe ?tipo=&categoria= (o valor de um novo lançamento, ou a edição). */
  destino: string;
  /** Para onde o ✕ leva na página própria. */
  fechar: string;
  tipoInicial: EntryType;
}

export async function carregarEscolha(
  id: string,
  { tipo, editar }: { tipo?: string; editar?: string },
): Promise<DadosDaEscolha> {
  const { obra, lancamento } = editar
    ? await carregarLancamento(id, editar)
    : { obra: await buscarObraAtiva(id), lancamento: undefined };
  const edicao = lancamento && `/obras/${obra.id}/financeiro/${lancamento.id}/editar`;
  return {
    obra,
    lancamento,
    destino: edicao ?? `/obras/${obra.id}/lancar/valor`,
    fechar: edicao ?? `/obras/${obra.id}/financeiro`,
    tipoInicial: tipo === 'receita' ? 'receita' : 'despesa',
  };
}

/** O valor de um lançamento novo. Tipo e categoria vêm da URL e são conferidos aqui e de novo ao salvar. */
export async function carregarValor(
  id: string,
  { tipo, categoria }: { tipo?: string; categoria?: string },
): Promise<{ obra: Project; props: PropsDoFormularioDeValor }> {
  const obra = await buscarObraAtiva(id);
  if (!isEntryType(tipo) || !isCategoryOfType(tipo, categoria)) {
    redirect(`/obras/${obra.id}/lancar${tipo === 'receita' ? '?tipo=receita' : ''}`);
  }
  return {
    obra,
    props: {
      obraId: obra.id,
      tipo,
      categoria,
      rotuloDaCategoria: categoryLabel(tipo, categoria),
      hoje: todayInSaoPaulo(),
      etapa: tipo === 'despesa' ? await carregarCampoDaEtapa(obra.id) : undefined,
    },
  };
}

/**
 * Editar reabre o valor já preenchido. Quem toca em "trocar" escolhe outra
 * categoria e volta com ?tipo=&categoria=. Tipo e categoria da URL valem só se
 * forem um par válido; o servidor confere de novo ao salvar.
 */
export async function carregarEdicao(
  id: string,
  lancamentoId: string,
  pedido: { tipo?: string; categoria?: string },
): Promise<{ obra: Project; props: PropsDoFormularioDeValor }> {
  const { obra, lancamento } = await carregarLancamento(id, lancamentoId);
  let tipo: EntryType = lancamento.type;
  let categoria: Category = lancamento.category;
  if (isEntryType(pedido.tipo) && isCategoryOfType(pedido.tipo, pedido.categoria)) {
    tipo = pedido.tipo;
    categoria = pedido.categoria;
  }
  return {
    obra,
    props: {
      obraId: obra.id,
      tipo,
      categoria,
      rotuloDaCategoria: categoryLabel(tipo, categoria),
      hoje: todayInSaoPaulo(),
      etapa: tipo === 'despesa' ? await carregarCampoDaEtapa(obra.id, lancamento) : undefined,
      edicao: {
        id: lancamento.id,
        valorCentavos: lancamento.amountCents,
        data: lancamento.date,
        descricao: lancamento.description,
        tipo: lancamento.type,
        categoria: lancamento.category,
      },
    },
  };
}
