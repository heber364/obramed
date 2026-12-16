import { describe, expect, it } from 'vitest';
import { LADO_MAXIMO, limparImagem, tipoPelosBytes } from '@/lib/imagens';
import {
  JPEG_COM_EXIF,
  JPEG_PROGRESSIVO,
  PNG_COM_TEXTO,
  WEBP_ANIMADO,
  WEBP_COM_EXIF,
  WEBP_SEM_PERDA,
} from './imagens.fixtures';

const bytes = (b64: string) => new Uint8Array(Buffer.from(b64, 'base64'));
const texto = (b: Uint8Array) => Buffer.from(b).toString('latin1');
const juntar = (...partes: (number[] | Uint8Array | string)[]) =>
  new Uint8Array(partes.flatMap((p) => (typeof p === 'string' ? [...Buffer.from(p, 'latin1')] : [...p])));

function limpa(b: Uint8Array) {
  const r = limparImagem(b);
  if (!r.ok) throw new Error(`recusou: ${r.motivo}`);
  return r.imagem;
}

/** Segmento JPEG: FF, marcador, tamanho (2 bytes) e dados. */
function seg(marcador: number, dados: number[] | string): number[] {
  const d = typeof dados === 'string' ? [...Buffer.from(dados, 'latin1')] : dados;
  const n = d.length + 2;
  return [0xff, marcador, n >> 8, n & 0xff, ...d];
}

/** JPEG montado à mão: estrutura válida, sem precisar ser decodificável. */
function jpegMontado(opcoes: { largura?: number; altura?: number; depois?: string; extra?: number[] } = {}) {
  const { largura = 640, altura = 480, depois = '', extra = [] } = opcoes;
  return juntar(
    [0xff, 0xd8],
    seg(0xe0, 'JFIF\0\x01\x01\0\0\x01\0\x01\0\0'),
    seg(0xe1, 'Exif\0\0GPSLatitude -23.55 inventado'),
    seg(0xe1, 'http://ns.adobe.com/xap/1.0/\0<x:xmpmeta>autor de teste</x:xmpmeta>'),
    seg(0xe2, 'ICC_PROFILE\0\x01\x01perfil'),
    seg(0xe2, 'MPF\0imagem embutida'),
    seg(0xed, 'Photoshop 3.0\0IPTC'),
    seg(0xfe, 'comentario de teste'),
    ...(extra.length ? [extra] : []),
    seg(0xdb, [0, ...new Array(64).fill(1)]),
    seg(0xc0, [8, altura >> 8, altura & 0xff, largura >> 8, largura & 0xff, 1, 1, 0x11, 0]),
    seg(0xc4, [0, ...new Array(16).fill(0)]),
    seg(0xdd, [0, 8]),
    seg(0xda, [1, 1, 0, 0, 63, 0]),
    // Dados com byte escapado (FF 00), reinício (FF D0) e preenchimento (FF FF).
    [0x12, 0x34, 0xff, 0x00, 0x56, 0xff, 0xd0, 0x78, 0xff],
    [0xff, 0xd9],
    depois,
  );
}

describe('tipo pelos bytes', () => {
  it('reconhece JPEG, PNG e WebP sem olhar extensão', () => {
    expect(tipoPelosBytes(bytes(JPEG_COM_EXIF))).toBe('image/jpeg');
    expect(tipoPelosBytes(bytes(PNG_COM_TEXTO))).toBe('image/png');
    expect(tipoPelosBytes(bytes(WEBP_COM_EXIF))).toBe('image/webp');
  });

  it('recusa o que não é imagem permitida', () => {
    for (const outro of [
      'GIF89a....',
      '<svg xmlns="http://www.w3.org/2000/svg">',
      '%PDF-1.7',
      'PK\x03\x04',
      '',
    ]) {
      expect(tipoPelosBytes(juntar(outro))).toBeNull();
      expect(limparImagem(juntar(outro))).toEqual({ ok: false, motivo: 'tipo' });
    }
    expect(tipoPelosBytes(juntar('RIFF\0\0\0\0WAVE'))).toBeNull();
  });
});

describe('JPEG', () => {
  it('tira EXIF, XMP, MPF, IPTC e comentário, e mantém o que a imagem precisa', () => {
    const img = limpa(jpegMontado());
    const t = texto(img.bytes);
    expect(img).toMatchObject({ tipo: 'image/jpeg', largura: 640, altura: 480 });
    for (const fora of ['Exif', 'GPS', 'xmpmeta', 'MPF', 'Photoshop', 'comentario'])
      expect(t).not.toContain(fora);
    expect(t).toContain('JFIF');
    expect(t).toContain('ICC_PROFILE');
    expect(t.startsWith('\xff\xd8')).toBe(true);
    expect(t.endsWith('\xff\xd9')).toBe(true);
    // Os dados comprimidos passam inteiros, com os escapes.
    expect([...img.bytes]).toEqual(
      expect.arrayContaining([0x12, 0x34, 0xff, 0x00, 0x56, 0xff, 0xd0, 0x78, 0xff, 0xff, 0xd9]),
    );
  });

  it('descarta tudo depois do fim da imagem', () => {
    const img = limpa(jpegMontado({ depois: 'PK\x03\x04arquivo-escondido.zip' }));
    expect(texto(img.bytes)).not.toContain('PK');
    expect(texto(img.bytes).endsWith('\xff\xd9')).toBe(true);
  });

  it('tira APP0 que não é JFIF e outros APPs', () => {
    const img = limpa(
      jpegMontado({ extra: [...seg(0xe0, 'JFXXmini'), ...seg(0xe3, 'outro app'), ...seg(0xef, 'app15')] }),
    );
    const t = texto(img.bytes);
    expect(t).not.toContain('JFXX');
    expect(t).not.toContain('outro app');
    expect(t).not.toContain('app15');
  });

  it('limpa um JPEG de verdade e lê as medidas', () => {
    const original = bytes(JPEG_COM_EXIF);
    expect(texto(original)).toContain('Fabricante Teste');
    expect(texto(original)).toContain('comentario de teste');
    const img = limpa(original);
    expect(img).toMatchObject({ largura: 24, altura: 16 });
    expect(texto(img.bytes)).not.toContain('Fabricante Teste');
    expect(texto(img.bytes)).not.toContain('Exif');
    expect(texto(img.bytes)).not.toContain('comentario de teste');
    expect(img.bytes.length).toBeLessThan(original.length);
  });

  it('aceita JPEG progressivo, com várias tabelas e varreduras', () => {
    expect(limpa(bytes(JPEG_PROGRESSIVO))).toMatchObject({ largura: 24, altura: 16 });
  });

  it('limpar de novo não muda nada', () => {
    const uma = limpa(bytes(JPEG_COM_EXIF)).bytes;
    expect(limpa(uma).bytes).toEqual(uma);
  });

  it('recusa JPEG truncado, sem SOF, sem fim ou com marcador solto', () => {
    const inteiro = jpegMontado();
    for (const corte of [3, 10, 60, 200, inteiro.length - 2, inteiro.length - 1])
      expect(limparImagem(inteiro.subarray(0, corte))).toEqual({ ok: false, motivo: 'estrutura' });
    const semSof = juntar([0xff, 0xd8], seg(0xda, [1, 1, 0, 0, 63, 0]), [1, 2], [0xff, 0xd9]);
    expect(limparImagem(semSof)).toEqual({ ok: false, motivo: 'estrutura' });
    const tamanhoMentiroso = juntar([0xff, 0xd8], [0xff, 0xe1, 0xff, 0xff, 1, 2, 3]);
    expect(limparImagem(tamanhoMentiroso)).toEqual({ ok: false, motivo: 'estrutura' });
    const doisSof = jpegMontado({ extra: seg(0xc0, [8, 0, 1, 0, 1, 1, 1, 0x11, 0]) });
    expect(limparImagem(doisSof)).toEqual({ ok: false, motivo: 'estrutura' });
  });

  it('recusa lado acima do máximo e medida zero', () => {
    expect(limparImagem(jpegMontado({ largura: LADO_MAXIMO + 1 }))).toEqual({
      ok: false,
      motivo: 'grande_demais',
    });
    expect(limparImagem(jpegMontado({ altura: LADO_MAXIMO + 1 }))).toEqual({
      ok: false,
      motivo: 'grande_demais',
    });
    expect(limpa(jpegMontado({ largura: LADO_MAXIMO, altura: 3072 }))).toMatchObject({
      largura: LADO_MAXIMO,
    });
    expect(limparImagem(jpegMontado({ altura: 0 }))).toEqual({ ok: false, motivo: 'estrutura' });
  });
});

describe('PNG', () => {
  it('tira texto e EXIF e mantém a imagem', () => {
    const original = bytes(PNG_COM_TEXTO);
    expect(texto(original)).toContain('Pessoa de teste');
    const img = limpa(original);
    expect(img).toMatchObject({ tipo: 'image/png', largura: 24, altura: 16 });
    const t = texto(img.bytes);
    for (const fora of ['tEXt', 'iTXt', 'eXIf', 'Pessoa de teste', 'texto de teste'])
      expect(t).not.toContain(fora);
    expect(t).toContain('IHDR');
    expect(t).toContain('IDAT');
    expect(t.endsWith('IEND\xae\x42\x60\x82')).toBe(true);
  });

  it('descarta tudo depois do IEND', () => {
    const img = limpa(juntar(bytes(PNG_COM_TEXTO), 'PK\x03\x04escondido'));
    expect(texto(img.bytes)).not.toContain('escondido');
  });

  it('recusa PNG truncado ou com CRC errado', () => {
    const original = bytes(PNG_COM_TEXTO);
    expect(limparImagem(original.subarray(0, original.length - 4))).toEqual({
      ok: false,
      motivo: 'estrutura',
    });
    expect(limparImagem(original.subarray(0, 40))).toEqual({ ok: false, motivo: 'estrutura' });
    const corrompido = original.slice();
    corrompido[20] = corrompido[20]! ^ 0xff; // dentro do IHDR
    expect(limparImagem(corrompido)).toEqual({ ok: false, motivo: 'estrutura' });
  });
});

describe('WebP', () => {
  it('tira o EXIF e apaga o bit dele no VP8X', () => {
    const original = bytes(WEBP_COM_EXIF);
    expect(texto(original)).toContain('EXIF');
    const img = limpa(original);
    expect(img).toMatchObject({ tipo: 'image/webp', largura: 24, altura: 16 });
    const t = texto(img.bytes);
    expect(t).not.toContain('EXIF');
    expect(t).not.toContain('Fabricante Teste');
    // Tamanho do RIFF bate com o arquivo novo.
    expect(new DataView(img.bytes.buffer, img.bytes.byteOffset).getUint32(4, true)).toBe(
      img.bytes.length - 8,
    );
    if (t.slice(12, 16) === 'VP8X') expect(img.bytes[20]! & 0x08).toBe(0);
  });

  it('aceita WebP sem perda e lê as medidas', () => {
    expect(limpa(bytes(WEBP_SEM_PERDA))).toMatchObject({ largura: 24, altura: 16 });
  });

  it('recusa WebP animado', () => {
    expect(limparImagem(bytes(WEBP_ANIMADO))).toEqual({ ok: false, motivo: 'animacao' });
  });

  it('descarta bytes depois do RIFF e recusa RIFF truncado', () => {
    const original = bytes(WEBP_SEM_PERDA);
    const img = limpa(juntar(original, 'escondido'));
    expect(texto(img.bytes)).not.toContain('escondido');
    expect(limparImagem(original.subarray(0, original.length - 3))).toEqual({
      ok: false,
      motivo: 'estrutura',
    });
  });
});
