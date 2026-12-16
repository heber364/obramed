import 'server-only';
import { notFound } from 'next/navigation';
import { exigirSessao } from '@/auth/exigir-sessao';
import type { Categoria, Lancamento, Obra, TipoDeLancamento } from '@/dominio/entidades';
import {
  ehCategoriaDoTipo,
  ehTipoDeLancamento,
  resumirTotais,
  type Resumo,
} from '@/dominio/regras/lancamentos';
import { dados } from '@/infra/dados';
import { limitesDoMes } from '@/lib/datas';

export interface Filtro {
  tipo: TipoDeLancamento;
  categoria: Categoria;
}

/** "despesa.material" → filtro; qualquer outra coisa → sem filtro. */
export function lerFiltro(texto: string | undefined): Filtro | undefined {
  const [tipo, categoria] = (texto ?? '').split('.');
  if (!ehTipoDeLancamento(tipo) || !ehCategoriaDoTipo(tipo, categoria)) return undefined;
  return { tipo, categoria };
}

export function textoDoFiltro(f: Filtro): string {
  return `${f.tipo}.${f.categoria}`;
}

export interface TelaDoDinheiro {
  obra: Obra;
  resumo: Resumo;
  lancamentos: Lancamento[];
  /** Soma da lista quando há filtro. */
  totalDoFiltroCentavos: number;
  lancado: Lancamento | undefined;
}

/** Tudo o que a lista do mês mostra, numa transação só e da empresa da sessão. */
export async function carregarDinheiro(
  obraId: string,
  mes: string,
  filtro: Filtro | undefined,
  lancadoId: string | undefined,
): Promise<TelaDoDinheiro> {
  const sessao = await exigirSessao();
  const tela = await dados().naEmpresa(sessao, async (repos) => {
    const obra = await repos.obras.buscar(obraId);
    if (!obra || obra.arquivadaEm) return undefined;
    const periodo = { obraId: obra.id, ...limitesDoMes(mes) };
    const totais = await repos.lancamentos.totaisPorCategoria(periodo);
    const lancamentos = await repos.lancamentos.listar({ ...periodo, ...filtro });
    const lancado = lancadoId ? await repos.lancamentos.buscar(lancadoId) : undefined;
    return {
      obra,
      resumo: resumirTotais(totais),
      lancamentos,
      totalDoFiltroCentavos: lancamentos.reduce((soma, l) => soma + l.valorCentavos, 0),
      lancado: lancado?.obraId === obra.id ? lancado : undefined,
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
): Promise<{ obra: Obra; lancamento: Lancamento }> {
  const sessao = await exigirSessao();
  const achado = await dados().naEmpresa(sessao, async (repos) => {
    const obra = await repos.obras.buscar(obraId);
    if (!obra || obra.arquivadaEm) return undefined;
    const lancamento = await repos.lancamentos.buscar(lancamentoId);
    if (!lancamento || lancamento.obraId !== obra.id) return undefined;
    return { obra, lancamento };
  });
  if (!achado) notFound();
  return achado;
}
