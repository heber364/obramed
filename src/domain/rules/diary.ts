import type {
  AlteracaoDoRegistro,
  Clima,
  NovoRegistroDoDiario,
  Obra,
  RegistroDoDiario,
  ResultadoDoRegistro,
} from '../entities';
import { labels } from '@/i18n/pt-BR/labels';
import type { RepositoriosDaEmpresa } from '../repositories';

// Regras do diário de obra (#14). Tudo aqui roda dentro de `naEmpresa`, então
// só enxerga a empresa da sessão.

export const EQUIPE_MAXIMA = 999;
export const SERVICOS_MAXIMO = 500;
/** Quantos dias a linha do tempo carrega por vez. */
export const DIAS_POR_PAGINA = 20;

export interface OpcaoDeClima {
  valor: Clima;
  rotulo: string;
}

/** Na ordem dos botões da tela. */
export const CLIMAS: readonly OpcaoDeClima[] = [
  { valor: 'sol', rotulo: labels.weather.sun },
  { valor: 'nublado', rotulo: labels.weather.cloudy },
  { valor: 'chuva', rotulo: labels.weather.rain },
  { valor: 'chuva_forte', rotulo: labels.weather.heavyRain },
];

export function ehClima(texto: unknown): texto is Clima {
  return CLIMAS.some((c) => c.valor === texto);
}

export function rotuloDoClima(clima: Clima): string {
  return CLIMAS.find((c) => c.valor === clima)?.rotulo ?? clima;
}

/** "1 pessoa", "6 pessoas", "Ninguém". */
export function textoDaEquipe(equipe: number): string {
  if (equipe === 0) return labels.crew.nobody;
  return equipe === 1 ? labels.crew.onePerson : labels.crew.people(equipe);
}

const obraAtiva = (obra: Obra | undefined): obra is Obra => obra !== undefined && obra.arquivadaEm === null;

/**
 * sem_obra: obra arquivada, de outra empresa ou que não existe (a mesma
 * resposta para as três). data_futura: o diário só registra até hoje.
 */
export type ResultadoNoDiario = ResultadoDoRegistro | { situacao: 'sem_obra' } | { situacao: 'data_futura' };

/** Registra o dia numa obra ativa. `hoje` é a data de hoje em São Paulo. */
export async function registrarNoDiario(
  repos: RepositoriosDaEmpresa,
  novo: NovoRegistroDoDiario,
  hoje: string,
): Promise<ResultadoNoDiario> {
  if (novo.data > hoje) return { situacao: 'data_futura' };
  if (!obraAtiva(await repos.obras.buscar(novo.obraId))) return { situacao: 'sem_obra' };
  return (await repos.diario.criar(novo)) ?? { situacao: 'sem_obra' };
}

/**
 * Edita o registro do dia `data` da obra ativa. Pode trocar a data; se a nova
 * já tem registro, volta dia_ja_registrado e nada muda. Registro que sumiu dá
 * sem_obra, como obra arquivada: a tela manda de volta para o diário.
 */
export async function editarNoDiario(
  repos: RepositoriosDaEmpresa,
  obraId: string,
  data: string,
  alteracao: AlteracaoDoRegistro,
  hoje: string,
): Promise<ResultadoNoDiario> {
  if (alteracao.data !== undefined && alteracao.data > hoje) return { situacao: 'data_futura' };
  const registro = await registroDaObraAtiva(repos, obraId, data);
  if (!registro) return { situacao: 'sem_obra' };
  return (await repos.diario.alterar(registro.id, alteracao)) ?? { situacao: 'sem_obra' };
}

/** O registro do dia, se a obra está ativa. */
export async function registroDaObraAtiva(
  repos: RepositoriosDaEmpresa,
  obraId: string,
  data: string,
): Promise<RegistroDoDiario | undefined> {
  if (!obraAtiva(await repos.obras.buscar(obraId))) return undefined;
  return repos.diario.buscarPorData(obraId, data);
}

export interface PaginaDaLinhaDoTempo {
  registros: RegistroDoDiario[];
  /** Data para pedir a próxima página, ou undefined se acabou. */
  proximaAntesDe: string | undefined;
}

/**
 * Uma página da linha do tempo, do dia mais novo para o mais antigo. Pede um
 * dia a mais para saber se ainda tem página depois. undefined se a obra não
 * está ativa.
 */
export async function linhaDoTempo(
  repos: RepositoriosDaEmpresa,
  obraId: string,
  antesDe?: string,
): Promise<PaginaDaLinhaDoTempo | undefined> {
  if (!obraAtiva(await repos.obras.buscar(obraId))) return undefined;
  const lidos = await repos.diario.listar(obraId, {
    ...(antesDe !== undefined && { antesDe }),
    limite: DIAS_POR_PAGINA + 1,
  });
  const registros = lidos.slice(0, DIAS_POR_PAGINA);
  const temMais = lidos.length > DIAS_POR_PAGINA;
  return { registros, proximaAntesDe: temMais ? registros.at(-1)?.data : undefined };
}
