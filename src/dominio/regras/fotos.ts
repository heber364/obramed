import type { ArmazenamentoDeArquivos } from '../armazenamento';
import type { Arquivo, Obra, TipoDeImagem } from '../entidades';
import type { RepositoriosDaEmpresa, TentativasLoginRepositorio } from '../repositorios';
import { limiteDeFotosPorObra, planoVigente } from './planos';

/** Foto já reduzida no celular. A Vercel recusa corpo acima de 4,5 MB. */
export const TAMANHO_MAXIMO = 4 * 1024 * 1024;
/** Lado maior da miniatura: a tela pede 400 px; aceita até 512 px. */
export const LADO_MAXIMO_DA_MINIATURA = 512;
/** Espaço por empresa (foto e miniatura), confirmado pelo Héber. */
export const COTA_POR_EMPRESA = 500 * 1024 * 1024;
/** Fotos por pessoa a cada janela. */
export const ENVIOS_POR_JANELA = 60;
export const JANELA_DE_ENVIOS_MS = 10 * 60 * 1000;

/** Imagem já conferida e limpa (src/lib/imagens.ts). */
export interface ImagemConferida {
  tipo: TipoDeImagem;
  bytes: Uint8Array;
  largura: number;
  altura: number;
}

/** O diário não vai antes disto (o mesmo piso do banco e do link do dono). */
export const PRIMEIRO_DIA_DO_DIARIO = '2000-01-01';

export interface EnvioDeFoto {
  obraId: string;
  /** AAAA-MM-DD: o dia do diário aberto na tela. Já validado como data. */
  dataDoDiario: string;
  /** Hoje em São Paulo, AAAA-MM-DD. Foto não vai para dia futuro. */
  hoje: string;
  foto: ImagemConferida;
  miniatura: ImagemConferida;
}

export type ResultadoDoEnvio =
  | { situacao: 'enviada'; arquivo: Arquivo }
  | { situacao: 'sem_obra' }
  | { situacao: 'dia_invalido' }
  | { situacao: 'miniatura_invalida' }
  | { situacao: 'grande_demais' }
  | { situacao: 'cota_cheia' }
  /** Grátis com a obra no limite de fotos (#75). As que já estão ficam. */
  | { situacao: 'limite_do_plano'; limite: number };

const obraAtiva = (obra: Obra | undefined): obra is Obra => obra !== undefined && obra.arquivadaEm === null;

/** O dia vale para ligar foto: entre o piso do diário e hoje. */
export function diaValidoParaFoto(data: string, hoje: string): boolean {
  return data >= PRIMEIRO_DIA_DO_DIARIO && data <= hoje;
}

/**
 * Grava uma foto na obra ativa. A ordem importa: confere a obra e a cota no
 * banco antes de gravar no armazenamento, para nada ir para o Blob à toa. Se
 * a gravação no banco falhar depois do Blob, o objeto fica órfão: só a chave
 * vai para o log, e a transação desfaz o resto.
 */
export async function enviarFoto(
  repos: RepositoriosDaEmpresa,
  armazenamento: ArmazenamentoDeArquivos,
  envio: EnvioDeFoto,
  novaChave: () => string,
  aviso: (mensagem: string) => void = () => {},
  agora: Date = new Date(),
): Promise<ResultadoDoEnvio> {
  const { foto, miniatura } = envio;
  if (
    miniatura.largura > LADO_MAXIMO_DA_MINIATURA ||
    miniatura.altura > LADO_MAXIMO_DA_MINIATURA ||
    miniatura.largura > foto.largura ||
    miniatura.altura > foto.altura
  )
    return { situacao: 'miniatura_invalida' };
  if (foto.bytes.length > TAMANHO_MAXIMO || miniatura.bytes.length > TAMANHO_MAXIMO)
    return { situacao: 'grande_demais' };
  if (!diaValidoParaFoto(envio.dataDoDiario, envio.hoje)) return { situacao: 'dia_invalido' };

  if (!obraAtiva(await repos.obras.buscar(envio.obraId))) return { situacao: 'sem_obra' };
  const limite = limiteDeFotosPorObra(planoVigente(await repos.assinatura.daEmpresa(), agora));
  if (limite !== null && (await repos.arquivos.listar(envio.obraId)).length >= limite)
    return { situacao: 'limite_do_plano', limite };
  const usado = await repos.arquivos.espacoUsado();
  if (usado + foto.bytes.length + miniatura.bytes.length > COTA_POR_EMPRESA)
    return { situacao: 'cota_cheia' };

  const chave = novaChave();
  const chaveMiniatura = `${chave}-m`;
  await armazenamento.gravar(chave, foto.bytes, foto.tipo);
  try {
    await armazenamento.gravar(chaveMiniatura, miniatura.bytes, miniatura.tipo);
    const arquivo = await repos.arquivos.criar({
      obraId: envio.obraId,
      chave,
      chaveMiniatura,
      tipo: foto.tipo,
      tipoMiniatura: miniatura.tipo,
      tamanho: foto.bytes.length,
      tamanhoMiniatura: miniatura.bytes.length,
      largura: foto.largura,
      altura: foto.altura,
      dataDoDiario: envio.dataDoDiario,
    });
    if (!arquivo) throw new Error('obra sumiu durante o envio');
    return { situacao: 'enviada', arquivo };
  } catch (erro) {
    // Tenta não deixar órfão; se nem isso der, só a chave vai para o log.
    for (const c of [chave, chaveMiniatura]) {
      await armazenamento.apagar(c).catch(() => aviso(`foto órfã no armazenamento: ${c}`));
    }
    throw erro;
  }
}

/**
 * Exclui a foto: marca no banco (fica quem excluiu e quando) e apaga os
 * objetos. Se apagar no armazenamento falhar, a foto já não aparece em lugar
 * nenhum; só a chave vai para o log.
 */
export async function excluirFoto(
  repos: RepositoriosDaEmpresa,
  armazenamento: ArmazenamentoDeArquivos,
  id: string,
  aviso: (mensagem: string) => void = () => {},
): Promise<boolean> {
  const arquivo = await repos.arquivos.buscar(id);
  if (!arquivo || !obraAtiva(await repos.obras.buscar(arquivo.obraId))) return false;
  if (!(await repos.arquivos.excluir(id))) return false;
  for (const c of [arquivo.chave, arquivo.chaveMiniatura]) {
    await armazenamento.apagar(c).catch(() => aviso(`foto excluída ficou no armazenamento: ${c}`));
  }
  return true;
}

export type ResultadoDaMudancaDeDia = 'movida' | 'sem_foto' | 'dia_invalido';

/**
 * Liga a foto a outro dia do diário (#72). sem_foto: a foto não existe, é de
 * outra empresa, de outra obra ou de obra arquivada (a mesma resposta).
 */
export async function moverFotoParaODia(
  repos: RepositoriosDaEmpresa,
  obraId: string,
  fotoId: string,
  data: string,
  hoje: string,
): Promise<ResultadoDaMudancaDeDia> {
  if (!diaValidoParaFoto(data, hoje)) return 'dia_invalido';
  const arquivo = await repos.arquivos.buscar(fotoId);
  if (arquivo?.obraId !== obraId || !obraAtiva(await repos.obras.buscar(obraId))) return 'sem_foto';
  return (await repos.arquivos.moverParaODia(fotoId, data)) ? 'movida' : 'sem_foto';
}

/**
 * Foto da obra para a rota de leitura. Foto excluída, de outra empresa ou de
 * obra arquivada volta como undefined. Obra arquivada também esconde as fotos,
 * como esconde lançamentos e diário.
 */
export async function fotoParaLer(
  repos: RepositoriosDaEmpresa,
  id: string,
): Promise<Pick<Arquivo, 'chave' | 'chaveMiniatura' | 'tipo' | 'tipoMiniatura'> | undefined> {
  const arquivo = await repos.arquivos.buscar(id);
  if (!arquivo || !obraAtiva(await repos.obras.buscar(arquivo.obraId))) return undefined;
  return arquivo;
}

// Limite de envios por pessoa, no mesmo mecanismo do limite de login: guardado
// no banco para valer com várias instâncias do app.
const chaveDoLimite = (usuarioId: string) => `envio-foto:${usuarioId}`;

export async function podeEnviarFoto(
  repo: TentativasLoginRepositorio,
  usuarioId: string,
  agora: Date = new Date(),
): Promise<boolean> {
  const chave = chaveDoLimite(usuarioId);
  const contagem = await repo.contarDesde([chave], new Date(agora.getTime() - JANELA_DE_ENVIOS_MS));
  return (contagem[chave] ?? 0) < ENVIOS_POR_JANELA;
}

export async function contarEnvioDeFoto(repo: TentativasLoginRepositorio, usuarioId: string): Promise<void> {
  await repo.registrar([chaveDoLimite(usuarioId)]);
}

/** Fotos que o formulário do dia aceita (#72). A galeria não tem esse limite. */
export const FOTOS_POR_DIA = 10;

/**
 * Ao salvar o dia (#72): as fotos mostradas no formulário vão para o dia
 * salvo, também quando a pessoa trocou a data. Foto apagada no meio do
 * caminho, de outra obra ou de outra empresa é pulada. Devolve quantas mudaram
 * de dia ou já estavam nele.
 */
export async function ligarFotosAoDia(
  repos: RepositoriosDaEmpresa,
  obraId: string,
  fotoIds: readonly string[],
  data: string,
  hoje: string,
): Promise<number> {
  let ligadas = 0;
  for (const id of new Set(fotoIds)) {
    if ((await moverFotoParaODia(repos, obraId, id, data, hoje)) === 'movida') ligadas++;
  }
  return ligadas;
}
