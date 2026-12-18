import { FOTOS_POR_DIA } from '@/dominio/regras/fotos';
import { horaEmSaoPaulo, hojeEmSaoPaulo, rotuloDoDia, semanaEDia } from '@/lib/datas';
import type { ItemDaFila } from './fila-de-envio';

// Textos e contas pequenas das telas de fotos (#13). Sem React, para testar.

/** O que a tela sabe de cada foto. Vai do servidor para o navegador. */
export interface FotoDaTela {
  id: string;
  /** Instante do envio, ISO. */
  criadoEm: string;
  criadoPorNome: string | null;
  /** AAAA-MM-DD: o dia do diário a que a foto pertence (#72). */
  dataDoDiario: string;
}

export interface GrupoDeFotos {
  /** AAAA-MM-DD em São Paulo. */
  data: string;
  rotulo: string;
  fotos: FotoDaTela[];
}

/**
 * Agrupa pelo dia do diário de cada foto (#72), na ordem que veio: o
 * repositório já ordena do dia mais novo para o mais antigo.
 */
export function agruparPorDia(fotos: FotoDaTela[], hoje: string): GrupoDeFotos[] {
  const grupos: GrupoDeFotos[] = [];
  for (const foto of fotos) {
    const data = foto.dataDoDiario;
    let grupo = grupos.at(-1);
    if (grupo?.data !== data) {
      grupo = { data, rotulo: rotuloDoDia(data, hoje), fotos: [] };
      grupos.push(grupo);
    }
    grupo.fotos.push(foto);
  }
  return grupos;
}

export function totalDeFotos(n: number): string {
  return n === 1 ? '1 foto' : `${n} fotos`;
}

/**
 * Texto alternativo e nome do link: "Foto 3 de 16/12, 09h24". A data é a do
 * dia do diário; a hora, a do envio, só quando o envio foi no mesmo dia.
 */
export function rotuloDaFoto(posicaoNoDia: number, foto: FotoDaTela): string {
  const instante = new Date(foto.criadoEm);
  const data = foto.dataDoDiario;
  const dia = `Foto ${posicaoNoDia} de ${data.slice(8, 10)}/${data.slice(5, 7)}`;
  return hojeEmSaoPaulo(instante) === data ? `${dia}, ${horaEmSaoPaulo(instante)}` : dia;
}

/** Rodapé do visualizador: "Terça, 16/12 · 09h24". */
export function quandoFoiEnviada(foto: FotoDaTela): string {
  const instante = new Date(foto.criadoEm);
  return `${semanaEDia(hojeEmSaoPaulo(instante))} · ${horaEmSaoPaulo(instante)}`;
}

/** Diálogo de apagar: "Foto de terça, 16/12, às 09h24." */
export function descricaoParaApagar(foto: FotoDaTela): string {
  const instante = new Date(foto.criadoEm);
  const dia = semanaEDia(hojeEmSaoPaulo(instante));
  return `Foto de ${dia.charAt(0).toLowerCase()}${dia.slice(1)}, às ${horaEmSaoPaulo(instante)}.`;
}

/** Original até 25 MB no celular; depois de reduzida, o servidor aceita até 4 MB. */
export const ORIGINAL_MAXIMO = 25 * 1024 * 1024;
export const LADO_DA_FOTO = 2048;
export const LADO_DA_MINIATURA = 400;
export const QUALIDADE_JPEG = 0.82;
/** Fotos enviadas ao mesmo tempo; o resto espera na fila. */
export const ENVIOS_AO_MESMO_TEMPO = 3;

export const MOTIVOS_DA_RECUSA = {
  tipo: 'Não é foto. Aceitamos JPG, PNG e WebP.',
  grande: 'Grande demais. Escolha fotos de até 25 MB.',
} as const;

/**
 * Confere o arquivo escolhido antes de reduzir. O tipo informado pelo celular
 * é só um primeiro filtro: o servidor confere pelos bytes. HEIC do iPhone
 * entra, porque o navegador que abre o HEIC o converte em JPEG na redução.
 */
export function motivoDaRecusa(arquivo: { type: string; size: number }): string | undefined {
  const tipo = arquivo.type.toLowerCase();
  const ehImagem = tipo === '' || tipo.startsWith('image/');
  if (!ehImagem || tipo === 'image/svg+xml' || tipo === 'image/gif') return MOTIVOS_DA_RECUSA.tipo;
  if (arquivo.size > ORIGINAL_MAXIMO) return MOTIVOS_DA_RECUSA.grande;
  return undefined;
}

/** Lados depois de reduzir: o maior fica com até `lado`, sem aumentar. */
export function ladosReduzidos(
  largura: number,
  altura: number,
  lado: number,
): { largura: number; altura: number } {
  const escala = Math.min(1, lado / Math.max(largura, altura));
  return {
    largura: Math.max(1, Math.round(largura * escala)),
    altura: Math.max(1, Math.round(altura * escala)),
  };
}

/** "Enviando 2 de 5 fotos": `feitas` já subiram, de `total` escolhidas nesta leva. */
export function textoDoEnvio(feitas: number, total: number): string {
  const atual = Math.min(feitas + 1, total);
  return total === 1 ? 'Enviando 1 foto' : `Enviando ${atual} de ${total} fotos`;
}

/** "1 foto não enviou." / "2 fotos não enviaram." */
export function textoDasFalhas(n: number): string {
  return n === 1 ? '1 foto não enviou.' : `${n} fotos não enviaram.`;
}

/** "2 arquivos não entraram" / "As outras 3 fotos estão sendo enviadas." */
export function textoDasRecusas(recusadas: number, aceitas: number): { titulo: string; detalhe: string } {
  const titulo = recusadas === 1 ? '1 arquivo não entrou' : `${recusadas} arquivos não entraram`;
  if (aceitas === 0) return { titulo, detalhe: 'Nenhuma foto foi enviada.' };
  const detalhe =
    aceitas === 1 ? 'A outra foto está sendo enviada.' : `As outras ${aceitas} fotos estão sendo enviadas.`;
  return { titulo, detalhe };
}

/** O que os campos de arquivo oferecem: o navegador ainda confere pelo tipo, e o servidor pelos bytes. */
export const TIPOS_ACEITOS = 'image/jpeg,image/png,image/webp,image/heic,image/heif';

/** Faixa sobre a miniatura enquanto a foto sobe. */
export function faixaDoItem(item: ItemDaFila): string {
  switch (item.estado) {
    case 'fila':
      return 'Na fila';
    case 'preparando':
      return 'Preparando…';
    case 'enviando':
      return `Enviando ${item.progresso}%`;
    case 'falhou':
      return 'Não enviou';
  }
}

/** Contador do "Fotos do dia" (#72): "4 de 10". */
export function contagemDoDia(n: number): string {
  return `${n} de ${FOTOS_POR_DIA}`;
}

/** Motivo para as fotos que passaram do limite do dia. */
export const DIA_CHEIO = `O dia já tem ${FOTOS_POR_DIA} fotos.`;

/**
 * Das fotos escolhidas, quantas cabem no dia: o limite menos as que já estão
 * nele e as que ainda estão subindo.
 */
export function vagasNoDia(noDia: number, subindo: number): number {
  return Math.max(0, FOTOS_POR_DIA - noDia - subindo);
}
