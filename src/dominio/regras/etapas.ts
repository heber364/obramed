import type { Etapa, EtapaNaLista, MudancaDeAndamento, Obra, ResultadoDoAndamento } from '../entidades';
import type { RepositoriosDaEmpresa } from '../repositorios';

// Regras do avanço físico da obra (issue #16). O banco confere de novo cada
// peso e percentual entre 0 e 100 (migração 0004); a soma dos pesos igual a 100
// é daqui, porque a lista é salva inteira e a soma só fecha no fim.

export const PESO_TOTAL = 100;
export const PASSO_DO_ANDAMENTO = 10;
export const MAXIMO_DE_ETAPAS = 40;
export const NOME_MAXIMO = 60;

export interface PesoEAndamento {
  peso: number;
  percentualConcluido: number;
}

/**
 * % da obra: soma de peso × percentual ÷ 100, arredondada para baixo (62,9
 * vira 62). Obra sem etapas devolve null: ela não foi medida, o que é
 * diferente de 0%. A obra só mostra 100% quando todas as etapas estão em 100%,
 * mesmo que uma etapa de peso 0 esteja faltando.
 */
export function percentualDaObra(etapas: readonly PesoEAndamento[]): number | null {
  if (etapas.length === 0) return null;
  let soma = 0;
  for (const e of etapas) soma += e.peso * e.percentualConcluido;
  const percentual = Math.min(PESO_TOTAL, Math.floor(soma / PESO_TOTAL));
  if (percentual === PESO_TOTAL && etapas.some((e) => e.percentualConcluido < 100)) return PESO_TOTAL - 1;
  return percentual;
}

/** Quantas etapas estão em 100%. */
export function etapasProntas(etapas: readonly PesoEAndamento[]): number {
  return etapas.filter((e) => e.percentualConcluido === 100).length;
}

/** "4 de 12 etapas prontas", "1 de 1 etapa pronta". */
export function textoDasProntas(etapas: readonly PesoEAndamento[]): string {
  const total = etapas.length;
  return `${etapasProntas(etapas)} de ${total} ${total === 1 ? 'etapa pronta' : 'etapas prontas'}`;
}

export function somaDosPesos(lista: readonly { peso: number }[]): number {
  return lista.reduce((soma, e) => soma + e.peso, 0);
}

export interface SituacaoDaSoma {
  soma: number;
  ok: boolean;
  /** Texto do aviso quando a soma não fecha 100; null quando fecha. */
  aviso: string | null;
}

/** "Soma 95%: faltam 5%. Ajuste os pesos para fechar 100%." ou "passam 5%". */
export function situacaoDaSoma(lista: readonly { peso: number }[]): SituacaoDaSoma {
  const soma = somaDosPesos(lista);
  if (soma === PESO_TOTAL) return { soma, ok: true, aviso: null };
  const diferenca = Math.abs(PESO_TOTAL - soma);
  const verbo =
    soma < PESO_TOTAL ? (diferenca === 1 ? 'falta' : 'faltam') : diferenca === 1 ? 'passa' : 'passam';
  return {
    soma,
    ok: false,
    aviso: `Soma ${soma}%: ${verbo} ${diferenca}%. Ajuste os pesos para fechar 100%.`,
  };
}

/** Confere a lista inteira antes de gravar. Nome e faixa de cada peso já vêm do zod. */
export function conferirListaDeEtapas(lista: readonly EtapaNaLista[]): string | null {
  if (lista.length === 0) return 'Cadastre pelo menos uma etapa.';
  if (lista.length > MAXIMO_DE_ETAPAS) return `Use até ${MAXIMO_DE_ETAPAS} etapas.`;
  return situacaoDaSoma(lista).aviso;
}

/**
 * Ponto de partida para casa térrea. Os pesos são uma proposta do design;
 * vale o Héber ou um engenheiro conferir.
 */
export const MODELO_CASA_TERREA: readonly EtapaNaLista[] = [
  { nome: 'Serviços preliminares', peso: 3 },
  { nome: 'Fundação', peso: 10 },
  { nome: 'Estrutura', peso: 15 },
  { nome: 'Alvenaria', peso: 12 },
  { nome: 'Cobertura', peso: 10 },
  { nome: 'Instalações elétricas', peso: 8 },
  { nome: 'Instalações hidráulicas', peso: 8 },
  { nome: 'Revestimentos', peso: 12 },
  { nome: 'Pisos', peso: 8 },
  { nome: 'Esquadrias', peso: 6 },
  { nome: 'Pintura', peso: 5 },
  { nome: 'Limpeza e entrega', peso: 3 },
];

const obraAtiva = (obra: Obra | undefined): obra is Obra => obra !== undefined && obra.arquivadaEm === null;

export type ResultadoDaLista =
  | { ok: true; etapas: Etapa[] }
  | { ok: false; motivo: 'sem_obra' | 'mudou' | 'ja_tem_etapas' }
  | { ok: false; motivo: 'lista'; aviso: string };

/**
 * Grava a lista de etapas da obra ativa. Recusa soma diferente de 100. Se
 * alguma etapa da lista sumiu (outra pessoa tirou), nada muda e volta 'mudou'.
 * Roda dentro de `naEmpresa`.
 */
export async function salvarEtapasDaObraAtiva(
  repos: RepositoriosDaEmpresa,
  obraId: string,
  lista: readonly EtapaNaLista[],
): Promise<ResultadoDaLista> {
  const aviso = conferirListaDeEtapas(lista);
  if (aviso) return { ok: false, motivo: 'lista', aviso };
  if (!obraAtiva(await repos.obras.buscar(obraId))) return { ok: false, motivo: 'sem_obra' };
  const etapas = await repos.etapas.salvarLista(obraId, [...lista]);
  if (!etapas) return { ok: false, motivo: 'mudou' };
  return { ok: true, etapas };
}

/**
 * Cria as etapas do modelo de casa térrea, todas em 0%. Só numa obra ativa e
 * ainda sem etapas, para um segundo toque não duplicar a lista.
 */
export async function criarEtapasDoModelo(
  repos: RepositoriosDaEmpresa,
  obraId: string,
): Promise<ResultadoDaLista> {
  if (!obraAtiva(await repos.obras.buscar(obraId))) return { ok: false, motivo: 'sem_obra' };
  if ((await repos.etapas.listar(obraId)).length > 0) return { ok: false, motivo: 'ja_tem_etapas' };
  return salvarEtapasDaObraAtiva(repos, obraId, MODELO_CASA_TERREA);
}

export interface AndamentoAtualizado extends ResultadoDoAndamento {
  /** % da obra antes e depois; iguais quando nada foi gravado. */
  obraAntes: number | null;
  obraDepois: number | null;
}

/**
 * Muda quanto da etapa está feito. Etapa tirada, de outra empresa ou de obra
 * arquivada volta como undefined. Com `esperado` diferente do valor atual,
 * nada é gravado e volta 'mudou_antes' com a etapa como está agora.
 */
export async function atualizarAndamentoDaEtapa(
  repos: RepositoriosDaEmpresa,
  etapaId: string,
  percentual: number,
  esperado?: number,
): Promise<AndamentoAtualizado | undefined> {
  const etapa = await repos.etapas.buscar(etapaId);
  if (!etapa || !obraAtiva(await repos.obras.buscar(etapa.obraId))) return undefined;
  const obraAntes = percentualDaObra(await repos.etapas.listar(etapa.obraId));
  const resultado = await repos.etapas.atualizarAndamento(etapaId, percentual, esperado);
  if (!resultado) return undefined;
  const obraDepois =
    resultado.situacao === 'salvo' ? percentualDaObra(await repos.etapas.listar(etapa.obraId)) : obraAntes;
  return { ...resultado, obraAntes, obraDepois };
}

/** O % da obra se a etapa passar para `percentual`, para a linha "A obra vai de 62% para 63%". */
export function percentualDaObraCom(
  etapas: readonly (PesoEAndamento & { id: string })[],
  etapaId: string,
  percentual: number,
): number | null {
  return percentualDaObra(
    etapas.map((e) => (e.id === etapaId ? { ...e, percentualConcluido: percentual } : e)),
  );
}

/**
 * O % da obra no começo do dia: cada etapa mudada hoje volta para o valor de
 * antes da primeira mudança do dia (o histórico guarda o "de").
 */
export function percentualNoInicioDoDia(
  etapas: readonly (PesoEAndamento & { id: string })[],
  historicos: ReadonlyMap<string, readonly MudancaDeAndamento[]>,
  inicioDoDia: Date,
): number | null {
  return percentualDaObra(
    etapas.map((e) => {
      const hoje = (historicos.get(e.id) ?? []).filter((m) => m.criadoEm >= inicioDoDia);
      const primeira = hoje.reduce<MudancaDeAndamento | undefined>(
        (mais, m) => (!mais || m.criadoEm < mais.criadoEm ? m : mais),
        undefined,
      );
      return primeira ? { ...e, percentualConcluido: primeira.de } : e;
    }),
  );
}

/** "Subiu de 62% hoje", "Desceu de 64% hoje" ou null quando não mudou. */
export function variacaoDoDia(noInicio: number | null, agora: number | null): string | null {
  if (noInicio === null || agora === null || noInicio === agora) return null;
  return `${agora > noInicio ? 'Subiu' : 'Desceu'} de ${noInicio}% hoje`;
}
