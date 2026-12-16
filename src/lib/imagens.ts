/**
 * Conferência e limpeza das fotos enviadas (#13). Função pura, sem
 * dependência: lê a estrutura do arquivo, confere o tipo pelos bytes, lê as
 * medidas e devolve uma cópia só com as partes da lista de permitidos.
 *
 * O servidor não confia que o celular passou a foto pelo canvas: qualquer
 * cliente pode mandar o arquivo cru, com EXIF (GPS, aparelho), XMP, outra
 * imagem embutida (MPF do iPhone) ou outro arquivo escondido depois do fim.
 * Por isso a limpeza é por lista de permitidos, como pediu o arquiteto:
 *
 * - JPEG: SOI, APP0 (JFIF), APP2 (ICC_PROFILE), DQT, SOF, DHT, DAC, DRI,
 *   SOS com os dados, EOI. Nada depois do EOI.
 * - PNG: IHDR, PLTE, tRNS, gAMA, cHRM, sRGB, iCCP, pHYs, IDAT, IEND.
 *   Nada depois do IEND.
 * - WebP: VP8, VP8L, VP8X (com os bits de EXIF e XMP apagados), ALPH, ICCP.
 *   Animação é recusada. Nada depois do fim do RIFF.
 *
 * Arquivo truncado, com estrutura inválida ou com mais de uma imagem é recusado.
 */

export type TipoDeImagem = 'image/jpeg' | 'image/png' | 'image/webp';

/** Lado maior aceito, em pixels. */
export const LADO_MAXIMO = 4096;

export interface ImagemLimpa {
  tipo: TipoDeImagem;
  bytes: Uint8Array;
  largura: number;
  altura: number;
}

export type MotivoDaRecusa =
  /** Não é JPEG, PNG nem WebP. */
  | 'tipo'
  /** Truncado, corrompido ou com estrutura que a limpeza não entende. */
  | 'estrutura'
  /** WebP animado. */
  | 'animacao'
  /** Um dos lados passa de LADO_MAXIMO. */
  | 'grande_demais';

export type ResultadoDaImagem = { ok: true; imagem: ImagemLimpa } | { ok: false; motivo: MotivoDaRecusa };

const ASSINATURA_PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** Tipo pelos primeiros bytes, sem olhar extensão nem o tipo que o navegador mandou. */
export function tipoPelosBytes(b: Uint8Array): TipoDeImagem | null {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length >= 8 && ASSINATURA_PNG.every((v, i) => b[i] === v)) return 'image/png';
  if (b.length >= 12 && ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 4) === 'WEBP') return 'image/webp';
  return null;
}

export function limparImagem(bytes: Uint8Array): ResultadoDaImagem {
  const tipo = tipoPelosBytes(bytes);
  if (!tipo) return { ok: false, motivo: 'tipo' };
  let r: Omit<ImagemLimpa, 'tipo'> | MotivoDaRecusa;
  try {
    r =
      tipo === 'image/jpeg' ? limparJpeg(bytes) : tipo === 'image/png' ? limparPng(bytes) : limparWebp(bytes);
  } catch {
    // Leitura fora dos limites ou algo que não devia acontecer: recusa.
    return { ok: false, motivo: 'estrutura' };
  }
  if (typeof r === 'string') return { ok: false, motivo: r };
  if (r.largura < 1 || r.altura < 1) return { ok: false, motivo: 'estrutura' };
  if (r.largura > LADO_MAXIMO || r.altura > LADO_MAXIMO) return { ok: false, motivo: 'grande_demais' };
  return { ok: true, imagem: { tipo, ...r } };
}

// ---------------------------------------------------------------- JPEG

/** Marcadores SOF: C0–CF menos DHT (C4), JPG (C8) e DAC (CC). */
function ehSof(m: number): boolean {
  return m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc;
}

function limparJpeg(b: Uint8Array): Omit<ImagemLimpa, 'tipo'> | MotivoDaRecusa {
  const saida = new Saida();
  saida.bytes(b, 0, 2); // SOI
  let p = 2;
  let largura = 0;
  let altura = 0;
  let viuSof = false;
  let viuSos = false;

  for (;;) {
    if (p >= b.length || b[p] !== 0xff) return 'estrutura';
    // Bytes 0xFF a mais antes do marcador são preenchimento.
    while (p < b.length && b[p] === 0xff) p++;
    if (p >= b.length) return 'estrutura';
    const m = b[p]!;
    p++;

    if (m === 0xd9) {
      // EOI. Tudo depois daqui é descartado.
      if (!viuSos) return 'estrutura';
      saida.bytes(Uint8Array.of(0xff, 0xd9));
      return { bytes: saida.juntar(), largura, altura };
    }
    if (m === 0xd8 || m === 0x00 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) return 'estrutura';

    if (p + 2 > b.length) return 'estrutura';
    const tamanho = u16be(b, p);
    if (tamanho < 2 || p + tamanho > b.length) return 'estrutura';
    const inicio = p - 2; // inclui FF e o marcador
    const fim = p + tamanho;
    const dados = p + 2;

    let manter = false;
    if (m === 0xe0) manter = ascii(b, dados, 5) === 'JFIF\0';
    else if (m === 0xe2) manter = ascii(b, dados, 12) === 'ICC_PROFILE\0';
    else if (m === 0xdb || m === 0xc4 || m === 0xcc || m === 0xdd) manter = true;
    else if (ehSof(m)) {
      if (viuSof || tamanho < 8) return 'estrutura';
      viuSof = true;
      manter = true;
      altura = u16be(b, dados + 1);
      largura = u16be(b, dados + 3);
    } else if (m === 0xda) {
      if (!viuSof) return 'estrutura';
      viuSos = true;
      saida.bytes(b, inicio, fim);
      // Dados comprimidos até o próximo marcador de verdade. FF 00 é byte
      // escapado, FF D0–D7 é reinício e FF FF é preenchimento.
      let q = fim;
      for (;;) {
        if (q + 1 >= b.length) return 'estrutura';
        if (b[q] === 0xff) {
          const seguinte = b[q + 1]!;
          if (seguinte === 0x00 || (seguinte >= 0xd0 && seguinte <= 0xd7)) {
            q += 2;
            continue;
          }
          if (seguinte !== 0xff) break;
        }
        q++;
      }
      saida.bytes(b, fim, q);
      p = q;
      continue;
    }
    // Todo o resto (APP1 com EXIF/XMP, APP2 MPF, APP13, COM, APP3–15...) sai.
    if (manter) saida.bytes(b, inicio, fim);
    p = fim;
  }
}

// ---------------------------------------------------------------- PNG

const CHUNKS_PNG = new Set(['IHDR', 'PLTE', 'tRNS', 'gAMA', 'cHRM', 'sRGB', 'iCCP', 'pHYs', 'IDAT', 'IEND']);

function limparPng(b: Uint8Array): Omit<ImagemLimpa, 'tipo'> | MotivoDaRecusa {
  const saida = new Saida();
  saida.bytes(b, 0, 8);
  let p = 8;
  let largura = 0;
  let altura = 0;
  let primeiro = true;
  let viuIdat = false;

  for (;;) {
    if (p + 12 > b.length) return 'estrutura';
    const tamanho = u32be(b, p);
    const tipo = ascii(b, p + 4, 4);
    const fim = p + 12 + tamanho;
    if (!/^[A-Za-z]{4}$/.test(tipo) || fim > b.length) return 'estrutura';
    if (crc32(b, p + 4, p + 8 + tamanho) !== u32be(b, p + 8 + tamanho)) return 'estrutura';

    if (primeiro) {
      if (tipo !== 'IHDR' || tamanho !== 13) return 'estrutura';
      largura = u32be(b, p + 8);
      altura = u32be(b, p + 12);
      primeiro = false;
    } else if (tipo === 'IHDR') return 'estrutura';
    if (tipo === 'IDAT') viuIdat = true;

    if (CHUNKS_PNG.has(tipo)) saida.bytes(b, p, fim);
    p = fim;
    if (tipo === 'IEND') {
      if (!viuIdat) return 'estrutura';
      return { bytes: saida.juntar(), largura, altura };
    }
  }
}

// ---------------------------------------------------------------- WebP

const VP8X_ANIMACAO = 0x02;
const VP8X_XMP = 0x04;
const VP8X_EXIF = 0x08;
const VP8X_ICC = 0x20;

function limparWebp(b: Uint8Array): Omit<ImagemLimpa, 'tipo'> | MotivoDaRecusa {
  const tamanhoRiff = u32le(b, 4);
  if (tamanhoRiff < 4 || 8 + tamanhoRiff > b.length) return 'estrutura';
  const fimRiff = 8 + tamanhoRiff; // bytes depois disso são descartados

  const pedacos: { tipo: string; inicio: number; fim: number }[] = [];
  let p = 12;
  while (p < fimRiff) {
    if (p + 8 > fimRiff) return 'estrutura';
    const tipo = ascii(b, p, 4);
    const tamanho = u32le(b, p + 4);
    const fimDados = p + 8 + tamanho;
    if (fimDados > fimRiff) return 'estrutura';
    // Pedaço de tamanho ímpar tem um byte de enchimento.
    const fim = Math.min(fimDados + (tamanho % 2), fimRiff);
    pedacos.push({ tipo, inicio: p, fim });
    p = fim;
  }
  if (pedacos.length === 0) return 'estrutura';
  if (pedacos.some((c) => c.tipo === 'ANIM' || c.tipo === 'ANMF')) return 'animacao';

  const imagens = pedacos.filter((c) => c.tipo === 'VP8 ' || c.tipo === 'VP8L');
  if (imagens.length !== 1) return 'estrutura';
  const imagem = imagens[0]!;
  const medidas = medidasDoBitstream(b, imagem.tipo, imagem.inicio + 8, imagem.fim);
  if (!medidas) return 'estrutura';

  const saida = new Saida();
  const primeiro = pedacos[0]!;
  if (primeiro.tipo === 'VP8X') {
    if (u32le(b, primeiro.inicio + 4) < 10) return 'estrutura';
    const flags = b[primeiro.inicio + 8]!;
    if (flags & VP8X_ANIMACAO) return 'animacao';
    const largura = u24le(b, primeiro.inicio + 12) + 1;
    const altura = u24le(b, primeiro.inicio + 15) + 1;
    if (largura !== medidas.largura || altura !== medidas.altura) return 'estrutura';
    const iccp = pedacos.find((c) => c.tipo === 'ICCP');
    const alph = pedacos.find((c) => c.tipo === 'ALPH');
    if (alph && imagem.tipo !== 'VP8 ') return 'estrutura';

    const vp8x = b.slice(primeiro.inicio, primeiro.inicio + 18);
    let novasFlags = flags & ~(VP8X_EXIF | VP8X_XMP);
    if (!iccp) novasFlags &= ~VP8X_ICC;
    vp8x[8] = novasFlags;
    vp8x[4] = 10;
    vp8x[5] = vp8x[6] = vp8x[7] = 0;
    saida.bytes(vp8x);
    // Ordem da especificação: VP8X, ICCP, ALPH, imagem.
    if (iccp && novasFlags & VP8X_ICC) saida.bytes(b, iccp.inicio, iccp.fim);
    if (alph) saida.bytes(b, alph.inicio, alph.fim);
    saida.bytes(b, imagem.inicio, imagem.fim);
    return { bytes: riff(saida.juntar()), ...medidas };
  }
  // Formato simples: o primeiro pedaço tem de ser a própria imagem.
  if (primeiro !== imagem) return 'estrutura';
  saida.bytes(b, imagem.inicio, imagem.fim);
  return { bytes: riff(saida.juntar()), ...medidas };
}

function medidasDoBitstream(
  b: Uint8Array,
  tipo: string,
  dados: number,
  fim: number,
): { largura: number; altura: number } | null {
  if (tipo === 'VP8 ') {
    // Quadro-chave: 3 bytes de cabeçalho, código 9D 01 2A, largura e altura (14 bits).
    if (dados + 10 > fim) return null;
    if ((b[dados]! & 0x01) !== 0) return null; // não é quadro-chave
    if (b[dados + 3] !== 0x9d || b[dados + 4] !== 0x01 || b[dados + 5] !== 0x2a) return null;
    return { largura: u16le(b, dados + 6) & 0x3fff, altura: u16le(b, dados + 8) & 0x3fff };
  }
  // VP8L: assinatura 0x2F e depois largura-1 e altura-1 em 14 bits cada.
  if (dados + 5 > fim || b[dados] !== 0x2f) return null;
  const bits = u32le(b, dados + 1);
  return { largura: (bits & 0x3fff) + 1, altura: ((bits >>> 14) & 0x3fff) + 1 };
}

function riff(corpo: Uint8Array): Uint8Array {
  const saida = new Uint8Array(12 + corpo.length);
  saida.set([0x52, 0x49, 0x46, 0x46], 0);
  new DataView(saida.buffer).setUint32(4, 4 + corpo.length, true);
  saida.set([0x57, 0x45, 0x42, 0x50], 8);
  saida.set(corpo, 12);
  return saida;
}

// ---------------------------------------------------------------- utilidades

class Saida {
  private partes: Uint8Array[] = [];
  bytes(b: Uint8Array, inicio = 0, fim = b.length) {
    this.partes.push(b.subarray(inicio, fim));
  }
  juntar(): Uint8Array {
    const total = this.partes.reduce((s, p) => s + p.length, 0);
    const saida = new Uint8Array(total);
    let p = 0;
    for (const parte of this.partes) {
      saida.set(parte, p);
      p += parte.length;
    }
    return saida;
  }
}

function byte(b: Uint8Array, i: number): number {
  const v = b[i];
  if (v === undefined) throw new RangeError('fora do arquivo');
  return v;
}
function ascii(b: Uint8Array, inicio: number, n: number): string {
  if (inicio + n > b.length) return '';
  return String.fromCharCode(...b.subarray(inicio, inicio + n));
}
function u16be(b: Uint8Array, i: number): number {
  return (byte(b, i) << 8) | byte(b, i + 1);
}
function u16le(b: Uint8Array, i: number): number {
  return byte(b, i) | (byte(b, i + 1) << 8);
}
function u24le(b: Uint8Array, i: number): number {
  return byte(b, i) | (byte(b, i + 1) << 8) | (byte(b, i + 2) << 16);
}
function u32be(b: Uint8Array, i: number): number {
  return ((byte(b, i) << 24) | (byte(b, i + 1) << 16) | (byte(b, i + 2) << 8) | byte(b, i + 3)) >>> 0;
}
function u32le(b: Uint8Array, i: number): number {
  return (byte(b, i) | (byte(b, i + 1) << 8) | (byte(b, i + 2) << 16) | (byte(b, i + 3) << 24)) >>> 0;
}

const TABELA_CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(b: Uint8Array, inicio: number, fim: number): number {
  let c = 0xffffffff;
  for (let i = inicio; i < fim; i++) c = TABELA_CRC[(c ^ byte(b, i)) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
