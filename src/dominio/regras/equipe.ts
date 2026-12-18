import type { NovaPessoaDaEquipe, PessoaDaEquipe, PresencaDoDia } from '../entidades';
import type { RepositoriosDaEmpresa } from '../repositorios';
import { EQUIPE_MAXIMA, registroDaObraAtiva } from './diario';

// Equipe da conta e "Quem veio hoje" (#73). Design na issue: a equipe é da
// conta e serve para todas as obras (decisão do Héber, 18/12). No dia, a
// pessoa marca quem veio e soma os "outros sem cadastro"; o número da equipe
// do registro passa a ser marcados + avulsos. Quem não cadastra ninguém
// continua só com o número, que vira todo "avulsos".

export const NOME_MAXIMO = 80;
export const FUNCAO_MAXIMO = 60;
/** Limite do cadastro, para uma conta não crescer sem fim. */
export const PESSOAS_NA_EQUIPE_MAXIMO = 200;

/** Chips da tela, nesta ordem. "Outra" abre o campo "Qual função?". */
export const FUNCOES_SUGERIDAS = [
  'Mestre de obras',
  'Pedreiro',
  'Servente',
  'Eletricista',
  'Encanador',
  'Carpinteiro',
  'Armador',
  'Pintor',
] as const;

/** Tira espaços das pontas; null se nome ou função ficam vazios ou longos demais. */
export function limparPessoa(dados: NovaPessoaDaEquipe): NovaPessoaDaEquipe | null {
  const nome = dados.nome.trim();
  const funcao = dados.funcao.trim();
  if (nome === '' || funcao === '' || nome.length > NOME_MAXIMO || funcao.length > FUNCAO_MAXIMO) return null;
  return { nome, funcao };
}

export type ResultadoDaPessoa =
  | { situacao: 'salva'; pessoa: PessoaDaEquipe }
  | { situacao: 'invalida' }
  | { situacao: 'equipe_cheia' }
  | { situacao: 'sem_pessoa' };

export async function cadastrarNaEquipe(
  repos: RepositoriosDaEmpresa,
  dados: NovaPessoaDaEquipe,
): Promise<ResultadoDaPessoa> {
  const limpa = limparPessoa(dados);
  if (!limpa) return { situacao: 'invalida' };
  if ((await repos.equipe.listar()).length >= PESSOAS_NA_EQUIPE_MAXIMO) return { situacao: 'equipe_cheia' };
  return { situacao: 'salva', pessoa: await repos.equipe.criar(limpa) };
}

/** sem_pessoa: não existe, é de outra empresa ou já foi tirada da equipe. */
export async function editarNaEquipe(
  repos: RepositoriosDaEmpresa,
  id: string,
  dados: NovaPessoaDaEquipe,
): Promise<ResultadoDaPessoa> {
  const limpa = limparPessoa(dados);
  if (!limpa) return { situacao: 'invalida' };
  const pessoa = await repos.equipe.alterar(id, limpa);
  return pessoa ? { situacao: 'salva', pessoa } : { situacao: 'sem_pessoa' };
}

/** Os dias antigos em que a pessoa aparece continuam iguais. */
export async function tirarDaEquipe(repos: RepositoriosDaEmpresa, id: string): Promise<boolean> {
  return repos.equipe.arquivar(id);
}

export type ResultadoDaVolta = 'voltou' | 'sem_pessoa' | 'equipe_cheia';

/** Põe de volta quem foi tirada ("Fora da equipe"), dentro do limite do cadastro. */
export async function porDeVoltaNaEquipe(
  repos: RepositoriosDaEmpresa,
  id: string,
): Promise<ResultadoDaVolta> {
  if ((await repos.equipe.listar()).length >= PESSOAS_NA_EQUIPE_MAXIMO) return 'equipe_cheia';
  return (await repos.equipe.porDeVolta(id)) ? 'voltou' : 'sem_pessoa';
}

export interface QuemVeio {
  /** Quem foi marcado, com a função do dia. */
  pessoas: PresencaDoDia[];
  /** "Outros sem cadastro". */
  avulsos: number;
}

/** Quem veio no dia da obra ativa; undefined se o dia não foi registrado. */
export async function quemVeioNoDia(
  repos: RepositoriosDaEmpresa,
  obraId: string,
  data: string,
): Promise<QuemVeio | undefined> {
  const registro = await registroDaObraAtiva(repos, obraId, data);
  if (!registro) return undefined;
  const pessoas = await repos.equipe.presencasDoRegistro(registro.id);
  return { pessoas, avulsos: Math.max(0, registro.equipe - pessoas.length) };
}

export type ResultadoDeQuemVeio = 'salva' | 'sem_registro' | 'lista_invalida';

/**
 * Grava quem veio no dia `data` da obra ativa e acerta o número da equipe
 * para marcados + avulsos. Só entra quem está na equipe; quem foi tirada
 * depois pode continuar no dia em que já estava, para editar um dia antigo
 * não apagar ninguém. sem_registro: o dia não foi registrado, ou a obra não
 * está ativa.
 */
export async function salvarQuemVeio(
  repos: RepositoriosDaEmpresa,
  obraId: string,
  data: string,
  quem: { pessoaIds: readonly string[]; avulsos: number },
): Promise<ResultadoDeQuemVeio> {
  const ids = [...new Set(quem.pessoaIds)];
  const total = ids.length + quem.avulsos;
  if (!Number.isInteger(quem.avulsos) || quem.avulsos < 0 || total > EQUIPE_MAXIMA) return 'lista_invalida';
  const registro = await registroDaObraAtiva(repos, obraId, data);
  if (!registro) return 'sem_registro';
  const jaNoDia = new Set((await repos.equipe.presencasDoRegistro(registro.id)).map((p) => p.pessoaId));
  const naEquipe = new Set((await repos.equipe.listar()).map((p) => p.id));
  if (!ids.every((id) => naEquipe.has(id) || jaNoDia.has(id))) return 'lista_invalida';
  if (!(await repos.equipe.salvarPresencas(registro.id, ids))) return 'lista_invalida';
  if (total !== registro.equipe) {
    const r = await repos.diario.alterar(registro.id, { equipe: total });
    if (r?.situacao !== 'salvo') return 'sem_registro';
  }
  return 'salva';
}

/**
 * Para "Repetir a equipe de ontem": quem veio no último dia anterior que tem
 * alguém marcado, só com quem ainda está na equipe. Não grava nada; a tela
 * marca e a pessoa confere antes de salvar.
 */
export async function equipeParaRepetir(
  repos: RepositoriosDaEmpresa,
  obraId: string,
  data: string,
): Promise<string[]> {
  const obra = await repos.obras.buscar(obraId);
  if (!obra || obra.arquivadaEm !== null) return [];
  const naEquipe = new Set((await repos.equipe.listar()).map((p) => p.id));
  return (await repos.equipe.presencasAnteriores(obraId, data)).filter((id) => naEquipe.has(id));
}
