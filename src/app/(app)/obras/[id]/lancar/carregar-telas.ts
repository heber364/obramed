import 'server-only';
import { redirect } from 'next/navigation';
import type { Categoria, Lancamento, Obra, TipoDeLancamento } from '@/dominio/entidades';
import { ehCategoriaDoTipo, ehTipoDeLancamento, rotuloDaCategoria } from '@/dominio/regras/lancamentos';
import { hojeEmSaoPaulo } from '@/lib/datas';
import { buscarObraAtiva } from '../buscar-obra';
import { carregarLancamento } from '../financeiro/carregar';
import { carregarCampoDaEtapa } from './valor/carregar-etapa';
import type { PropsDoFormularioDeValor } from './valor/formulario-valor';

// Dados das três telas do Lançar (categoria, valor e edição). As mesmas telas
// abrem como página própria (link salvo, recarregar) e como folha na própria
// tela (issue 117); as duas versões leem daqui. Quem chama confere a obra
// editável com exigirObraEditavel.

export interface DadosDaEscolha {
  obra: Obra;
  lancamento?: Lancamento;
  /** Tela que recebe ?tipo=&categoria= (o valor de um novo lançamento, ou a edição). */
  destino: string;
  /** Para onde o ✕ leva na página própria. */
  fechar: string;
  tipoInicial: TipoDeLancamento;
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
): Promise<{ obra: Obra; props: PropsDoFormularioDeValor }> {
  const obra = await buscarObraAtiva(id);
  if (!ehTipoDeLancamento(tipo) || !ehCategoriaDoTipo(tipo, categoria)) {
    redirect(`/obras/${obra.id}/lancar${tipo === 'receita' ? '?tipo=receita' : ''}`);
  }
  return {
    obra,
    props: {
      obraId: obra.id,
      tipo,
      categoria,
      rotuloDaCategoria: rotuloDaCategoria(tipo, categoria),
      hoje: hojeEmSaoPaulo(),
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
): Promise<{ obra: Obra; props: PropsDoFormularioDeValor }> {
  const { obra, lancamento } = await carregarLancamento(id, lancamentoId);
  let tipo: TipoDeLancamento = lancamento.tipo;
  let categoria: Categoria = lancamento.categoria;
  if (ehTipoDeLancamento(pedido.tipo) && ehCategoriaDoTipo(pedido.tipo, pedido.categoria)) {
    tipo = pedido.tipo;
    categoria = pedido.categoria;
  }
  return {
    obra,
    props: {
      obraId: obra.id,
      tipo,
      categoria,
      rotuloDaCategoria: rotuloDaCategoria(tipo, categoria),
      hoje: hojeEmSaoPaulo(),
      etapa: tipo === 'despesa' ? await carregarCampoDaEtapa(obra.id, lancamento) : undefined,
      edicao: {
        id: lancamento.id,
        valorCentavos: lancamento.valorCentavos,
        data: lancamento.data,
        descricao: lancamento.descricao,
        tipo: lancamento.tipo,
        categoria: lancamento.categoria,
      },
    },
  };
}
