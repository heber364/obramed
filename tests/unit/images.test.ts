import { describe, expect, it } from 'vitest';
import { MAX_SIDE, cleanImage, typeFromBytes } from '@/lib/images';
import {
  JPEG_WITH_EXIF,
  PROGRESSIVE_JPEG,
  PNG_WITH_TEXT,
  ANIMATED_WEBP,
  WEBP_WITH_EXIF,
  LOSSLESS_WEBP,
} from './images.fixtures';

const bytes = (b64: string) => new Uint8Array(Buffer.from(b64, 'base64'));
const text = (b: Uint8Array) => Buffer.from(b).toString('latin1');
const join = (...parts: (number[] | Uint8Array | string)[]) =>
  new Uint8Array(parts.flatMap((p) => (typeof p === 'string' ? [...Buffer.from(p, 'latin1')] : [...p])));

function clean(b: Uint8Array) {
  const r = cleanImage(b);
  if (!r.ok) throw new Error(`recusou: ${r.reason}`);
  return r.image;
}

/** Segmento JPEG: FF, marcador, tamanho (2 bytes) e dados. */
function segment(marker: number, payload: number[] | string): number[] {
  const d = typeof payload === 'string' ? [...Buffer.from(payload, 'latin1')] : payload;
  const n = d.length + 2;
  return [0xff, marker, n >> 8, n & 0xff, ...d];
}

/** Hand-built JPEG: valid structure, without needing to be decodable. */
function buildJpeg(options: { width?: number; height?: number; after?: string; extra?: number[] } = {}) {
  const { width: width = 640, height: height = 480, after: after = '', extra = [] } = options;
  return join(
    [0xff, 0xd8],
    segment(0xe0, 'JFIF\0\x01\x01\0\0\x01\0\x01\0\0'),
    segment(0xe1, 'Exif\0\0GPSLatitude -23.55 inventado'),
    segment(0xe1, 'http://ns.adobe.com/xap/1.0/\0<x:xmpmeta>autor de teste</x:xmpmeta>'),
    segment(0xe2, 'ICC_PROFILE\0\x01\x01perfil'),
    segment(0xe2, 'MPF\0imagem embutida'),
    segment(0xed, 'Photoshop 3.0\0IPTC'),
    segment(0xfe, 'comentario de teste'),
    ...(extra.length ? [extra] : []),
    segment(0xdb, [0, ...new Array(64).fill(1)]),
    segment(0xc0, [8, height >> 8, height & 0xff, width >> 8, width & 0xff, 1, 1, 0x11, 0]),
    segment(0xc4, [0, ...new Array(16).fill(0)]),
    segment(0xdd, [0, 8]),
    segment(0xda, [1, 1, 0, 0, 63, 0]),
    // Data with an escaped byte (FF 00), restart (FF D0) and padding (FF FF).
    [0x12, 0x34, 0xff, 0x00, 0x56, 0xff, 0xd0, 0x78, 0xff],
    [0xff, 0xd9],
    after,
  );
}

describe('type by the bytes', () => {
  it('recognizes JPEG, PNG and WebP without looking at the extension', () => {
    expect(typeFromBytes(bytes(JPEG_WITH_EXIF))).toBe('image/jpeg');
    expect(typeFromBytes(bytes(PNG_WITH_TEXT))).toBe('image/png');
    expect(typeFromBytes(bytes(WEBP_WITH_EXIF))).toBe('image/webp');
  });

  it('refuses what is not an allowed image', () => {
    for (const another of [
      'GIF89a....',
      '<svg xmlns="http://www.w3.org/2000/svg">',
      '%PDF-1.7',
      'PK\x03\x04',
      '',
    ]) {
      expect(typeFromBytes(join(another))).toBeNull();
      expect(cleanImage(join(another))).toEqual({ ok: false, reason: 'type' });
    }
    expect(typeFromBytes(join('RIFF\0\0\0\0WAVE'))).toBeNull();
  });
});

describe('JPEG', () => {
  it('removes EXIF, XMP, MPF, IPTC and comment, and keeps what the image needs', () => {
    const img = clean(buildJpeg());
    const t = text(img.bytes);
    expect(img).toMatchObject({ type: 'image/jpeg', width: 640, height: 480 });
    for (const outsideValue of ['Exif', 'GPS', 'xmpmeta', 'MPF', 'Photoshop', 'comentario'])
      expect(t).not.toContain(outsideValue);
    expect(t).toContain('JFIF');
    expect(t).toContain('ICC_PROFILE');
    expect(t.startsWith('\xff\xd8')).toBe(true);
    expect(t.endsWith('\xff\xd9')).toBe(true);
    // The compressed data passes through whole, with the escapes.
    expect([...img.bytes]).toEqual(
      expect.arrayContaining([0x12, 0x34, 0xff, 0x00, 0x56, 0xff, 0xd0, 0x78, 0xff, 0xff, 0xd9]),
    );
  });

  it('discards everything after the end of the image', () => {
    const img = clean(buildJpeg({ after: 'PK\x03\x04arquivo-escondido.zip' }));
    expect(text(img.bytes)).not.toContain('PK');
    expect(text(img.bytes).endsWith('\xff\xd9')).toBe(true);
  });

  it('removes APP0 that is not JFIF and other APPs', () => {
    const img = clean(
      buildJpeg({
        extra: [...segment(0xe0, 'JFXXmini'), ...segment(0xe3, 'outro app'), ...segment(0xef, 'app15')],
      }),
    );
    const t = text(img.bytes);
    expect(t).not.toContain('JFXX');
    expect(t).not.toContain('outro app');
    expect(t).not.toContain('app15');
  });

  it('cleans a real JPEG and reads the measures', () => {
    const original = bytes(JPEG_WITH_EXIF);
    expect(text(original)).toContain('Fabricante Teste');
    expect(text(original)).toContain('comentario de teste');
    const img = clean(original);
    expect(img).toMatchObject({ width: 24, height: 16 });
    expect(text(img.bytes)).not.toContain('Fabricante Teste');
    expect(text(img.bytes)).not.toContain('Exif');
    expect(text(img.bytes)).not.toContain('comentario de teste');
    expect(img.bytes.length).toBeLessThan(original.length);
  });

  it('accepts progressive JPEG, with several tables and scans', () => {
    expect(clean(bytes(PROGRESSIVE_JPEG))).toMatchObject({ width: 24, height: 16 });
  });

  it('cleaning again changes nothing', () => {
    const one = clean(bytes(JPEG_WITH_EXIF)).bytes;
    expect(clean(one).bytes).toEqual(one);
  });

  it('refuses a truncated JPEG, with no SOF, no end or with a loose marker', () => {
    const whole = buildJpeg();
    for (const cut of [3, 10, 60, 200, whole.length - 2, whole.length - 1])
      expect(cleanImage(whole.subarray(0, cut))).toEqual({ ok: false, reason: 'structure' });
    const withoutSof = join([0xff, 0xd8], segment(0xda, [1, 1, 0, 0, 63, 0]), [1, 2], [0xff, 0xd9]);
    expect(cleanImage(withoutSof)).toEqual({ ok: false, reason: 'structure' });
    const lyingSize = join([0xff, 0xd8], [0xff, 0xe1, 0xff, 0xff, 1, 2, 3]);
    expect(cleanImage(lyingSize)).toEqual({ ok: false, reason: 'structure' });
    const twoSof = buildJpeg({ extra: segment(0xc0, [8, 0, 1, 0, 1, 1, 1, 0x11, 0]) });
    expect(cleanImage(twoSof)).toEqual({ ok: false, reason: 'structure' });
  });

  it('refuses a side above the maximum and zero measure', () => {
    expect(cleanImage(buildJpeg({ width: MAX_SIDE + 1 }))).toEqual({
      ok: false,
      reason: 'too_large',
    });
    expect(cleanImage(buildJpeg({ height: MAX_SIDE + 1 }))).toEqual({
      ok: false,
      reason: 'too_large',
    });
    expect(clean(buildJpeg({ width: MAX_SIDE, height: 3072 }))).toMatchObject({
      width: MAX_SIDE,
    });
    expect(cleanImage(buildJpeg({ height: 0 }))).toEqual({ ok: false, reason: 'structure' });
  });
});

describe('PNG', () => {
  it('removes text and EXIF and keeps the image', () => {
    const original = bytes(PNG_WITH_TEXT);
    expect(text(original)).toContain('Pessoa de teste');
    const img = clean(original);
    expect(img).toMatchObject({ type: 'image/png', width: 24, height: 16 });
    const t = text(img.bytes);
    for (const outsideValue of ['tEXt', 'iTXt', 'eXIf', 'Pessoa de teste', 'texto de teste'])
      expect(t).not.toContain(outsideValue);
    expect(t).toContain('IHDR');
    expect(t).toContain('IDAT');
    expect(t.endsWith('IEND\xae\x42\x60\x82')).toBe(true);
  });

  it('discards everything after the IEND', () => {
    const img = clean(join(bytes(PNG_WITH_TEXT), 'PK\x03\x04escondido'));
    expect(text(img.bytes)).not.toContain('escondido');
  });

  it('refuses a truncated PNG or one with a wrong CRC', () => {
    const original = bytes(PNG_WITH_TEXT);
    expect(cleanImage(original.subarray(0, original.length - 4))).toEqual({
      ok: false,
      reason: 'structure',
    });
    expect(cleanImage(original.subarray(0, 40))).toEqual({ ok: false, reason: 'structure' });
    const corrupted = original.slice();
    corrupted[20] = corrupted[20]! ^ 0xff; // inside the IHDR
    expect(cleanImage(corrupted)).toEqual({ ok: false, reason: 'structure' });
  });
});

describe('WebP', () => {
  it('removes the EXIF and clears its bit in the VP8X', () => {
    const original = bytes(WEBP_WITH_EXIF);
    expect(text(original)).toContain('EXIF');
    const img = clean(original);
    expect(img).toMatchObject({ type: 'image/webp', width: 24, height: 16 });
    const t = text(img.bytes);
    expect(t).not.toContain('EXIF');
    expect(t).not.toContain('Fabricante Teste');
    // RIFF size matches the new file.
    expect(new DataView(img.bytes.buffer, img.bytes.byteOffset).getUint32(4, true)).toBe(
      img.bytes.length - 8,
    );
    if (t.slice(12, 16) === 'VP8X') expect(img.bytes[20]! & 0x08).toBe(0);
  });

  it('accepts lossless WebP and reads the measures', () => {
    expect(clean(bytes(LOSSLESS_WEBP))).toMatchObject({ width: 24, height: 16 });
  });

  it('refuses animated WebP', () => {
    expect(cleanImage(bytes(ANIMATED_WEBP))).toEqual({ ok: false, reason: 'animation' });
  });

  it('discards bytes after the RIFF and refuses a truncated RIFF', () => {
    const original = bytes(LOSSLESS_WEBP);
    const img = clean(join(original, 'escondido'));
    expect(text(img.bytes)).not.toContain('escondido');
    expect(cleanImage(original.subarray(0, original.length - 3))).toEqual({
      ok: false,
      reason: 'structure',
    });
  });
});
