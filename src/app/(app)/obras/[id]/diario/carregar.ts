import 'server-only';
import { notFound } from 'next/navigation';
import { exigirSessao } from '@/auth/exigir-sessao';
import type { Obra, RegistroDoDiario } from '@/dominio/entidades';
import { linhaDoTempo, type PaginaDaLinhaDoTempo } from '@/dominio/regras/diario';
import { equipeParaRepetir } from '@/dominio/regras/equipe';
import { linkVenceu } from '@/dominio/regras/link-do-dono';
import type { RepositoriosDaEmpresa } from '@/dominio/repositorios';
import { dados } from '@/infra/dados';
import { planoDaTela } from '@/app/planos/carregar';
import { fotoDaTela } from '../fotos/carregar';
import type { FotoDaTela } from '../fotos/textos';
import { ehDataValida, formatarData, hojeEmSaoPaulo } from '@/lib/datas';

// Leituras das telas do diário (#14). Obra arquivada, de outra empresa ou que
// não existe dá a mesma tela "Essa obra não está mais aqui".

/** A obra ativa e a primeira página da linha do tempo, numa transação só. */
export async function carregarDiario(obraId: string): Promise<{ obra: Obra; pagina: PaginaDaLinhaDoTempo }> {
  const sessao = await exigirSessao();
  const achado = await dados().naEmpresa(sessao, async (repos) => {
    const obra = await repos.obras.buscar(obraId);
    if (!obra || obra.arquivadaEm) return undefined;
    const pagina = await linhaDoTempo(repos, obra.id);
    return pagina && { obra, pagina };
  });
  if (!achado) notFound();
  return achado;
}

/** A obra ativa e o registro do dia, se tiver. Data inválida: não encontrado. */
export async function carregarDia(
  obraId: string,
  data: string,
): Promise<{ obra: Obra; registro: RegistroDoDiario | undefined }> {
  if (!ehDataValida(data)) notFound();
  const sessao = await exigirSessao();
  const achado = await dados().naEmpresa(sessao, async (repos) => {
    const obra = await repos.obras.buscar(obraId);
    if (!obra || obra.arquivadaEm) return undefined;
    return { obra, registro: await repos.diario.buscarPorData(obra.id, data) };
  });
  if (!achado) notFound();
  return achado;
}

/** Como carregarDia, mas dia sem registro também dá não encontrado. */
export async function carregarDiaRegistrado(
  obraId: string,
  data: string,
): Promise<{ obra: Obra; registro: RegistroDoDiario }> {
  const { obra, registro } = await carregarDia(obraId, data);
  if (!registro) notFound();
  return { obra, registro };
}

/** Alguém da equipe na lista do "Quem veio hoje". */
export interface PessoaNoDia {
  id: string;
  nome: string;
  funcao: string;
}

/** O que o "Quem veio hoje" precisa para abrir (#73). */
export interface EquipeDoFormulario {
  /** Quem está na equipe, mais quem foi tirada mas veio neste dia. */
  pessoas: PessoaNoDia[];
  marcados: string[];
  avulsos: number;
  /** Quem veio no último dia anterior com alguém marcado, só quem ainda está na equipe. */
  ontem: string[];
}

async function equipeDoFormulario(
  repos: RepositoriosDaEmpresa,
  obraId: string,
  data: string,
  registro: RegistroDoDiario | undefined,
): Promise<EquipeDoFormulario> {
  const todas = await repos.equipe.listar({ comArquivadas: true });
  const presencas = registro ? await repos.equipe.presencasDoRegistro(registro.id) : [];
  const funcaoNoDia = new Map(presencas.map((p) => [p.pessoaId, p.funcao]));
  const pessoas = todas
    .filter((p) => p.arquivadaEm === null || funcaoNoDia.has(p.id))
    .map((p) => ({ id: p.id, nome: p.nome, funcao: funcaoNoDia.get(p.id) ?? p.funcao }));
  return {
    pessoas,
    marcados: presencas.map((p) => p.pessoaId),
    avulsos: registro ? Math.max(0, registro.equipe - presencas.length) : 0,
    ontem: await equipeParaRepetir(repos, obraId, data),
  };
}

/** Fotos ligadas a um dia do diário (#72), na ordem da galeria. */
async function fotosDoDia(repos: RepositoriosDaEmpresa, obraId: string, data: string): Promise<FotoDaTela[]> {
  return (await repos.arquivos.listarDoDia(obraId, data)).map(fotoDaTela);
}

/** Para o formulário do dia: a obra ativa, o registro (se tiver), a equipe e as fotos do dia. */
export async function carregarFormularioDoDia(
  obraId: string,
  data: string,
  { soRegistrado = false }: { soRegistrado?: boolean } = {},
): Promise<{
  obra: Obra;
  registro: RegistroDoDiario | undefined;
  equipe: EquipeDoFormulario;
  fotos: FotoDaTela[];
}> {
  if (!ehDataValida(data)) notFound();
  const sessao = await exigirSessao();
  const achado = await dados().naEmpresa(sessao, async (repos) => {
    const obra = await repos.obras.buscar(obraId);
    if (!obra || obra.arquivadaEm) return undefined;
    const registro = await repos.diario.buscarPorData(obra.id, data);
    if (soRegistrado && !registro) return undefined;
    return {
      obra,
      registro,
      equipe: await equipeDoFormulario(repos, obra.id, data, registro),
      fotos: await fotosDoDia(repos, obra.id, data),
    };
  });
  if (!achado) notFound();
  return achado;
}

/** O que a folha "Compartilhar o diário" precisa (#74). */
export interface CompartilharDoDia {
  /** "16/03/2027" se a obra tem link do dono ativo e não vencido; null se não tem. */
  linkValeAte: string | null;
  pro: boolean;
  testeUsado: boolean;
  podeAssinar: boolean;
}

/** Quem esteve na obra no dia aberto, com a função do dia, as fotos do dia e o que o Compartilhar precisa. */
export async function carregarDiaAberto(
  obraId: string,
  data: string,
): Promise<{
  obra: Obra;
  registro: RegistroDoDiario;
  quem: { nome: string; funcao: string }[];
  compartilhar: CompartilharDoDia;
  fotos: FotoDaTela[];
}> {
  if (!ehDataValida(data)) notFound();
  const sessao = await exigirSessao();
  const achado = await dados().naEmpresa(sessao, async (repos) => {
    const obra = await repos.obras.buscar(obraId);
    if (!obra || obra.arquivadaEm) return undefined;
    const registro = await repos.diario.buscarPorData(obra.id, data);
    if (!registro) return undefined;
    const presencas = await repos.equipe.presencasDoRegistro(registro.id);
    const nomes = new Map((await repos.equipe.listar({ comArquivadas: true })).map((p) => [p.id, p.nome]));
    const quem = presencas.map((p) => ({ nome: nomes.get(p.pessoaId) ?? '', funcao: p.funcao }));
    const link = await repos.linksDoDono.atual(obra.id);
    const plano = await planoDaTela(repos, obra.id);
    const compartilhar: CompartilharDoDia = {
      linkValeAte: link && !linkVenceu(link) ? formatarData(hojeEmSaoPaulo(link.valeAte)) : null,
      pro: plano.plano === 'pro',
      testeUsado: plano.testeUsado,
      podeAssinar: plano.podeAssinar,
    };
    return { obra, registro, quem, fotos: await fotosDoDia(repos, obra.id, registro.data), compartilhar };
  });
  if (!achado) notFound();
  return achado;
}
