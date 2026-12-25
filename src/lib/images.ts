/**
 * Checking and cleaning of uploaded photos (issue 13). A pure function with no
 * dependencies: it reads the file structure, checks the type from the bytes,
 * reads the dimensions and returns a copy with only the allow-listed parts.
 *
 * The server does not trust that the phone ran the photo through a canvas: any
 * client can send the raw file, with EXIF (GPS, device), XMP, another embedded
 * image (the iPhone's MPF) or another file hidden after the end. That is why
 * the cleaning uses an allow list, as the architect asked:
 *
 * - JPEG: SOI, APP0 (JFIF), APP2 (ICC_PROFILE), DQT, SOF, DHT, DAC, DRI,
 *   SOS with its data, EOI. Nothing after the EOI.
 * - PNG: IHDR, PLTE, tRNS, gAMA, cHRM, sRGB, iCCP, pHYs, IDAT, IEND.
 *   Nothing after the IEND.
 * - WebP: VP8, VP8L, VP8X (with the EXIF and XMP bits cleared), ALPH, ICCP.
 *   Animation is rejected. Nothing after the end of the RIFF.
 *
 * A truncated file, one with an invalid structure or with more than one image
 * is rejected.
 */

export type ImageType = 'image/jpeg' | 'image/png' | 'image/webp';

/** Longest accepted side, in pixels. */
export const MAX_SIDE = 4096;

export interface CleanImage {
  type: ImageType;
  bytes: Uint8Array;
  width: number;
  height: number;
}

export type RejectionReason =
  /** Not a JPEG, PNG or WebP. */
  | 'type'
  /** Truncated, corrupt or with a structure the cleaning does not understand. */
  | 'structure'
  /** Animated WebP. */
  | 'animation'
  /** One of the sides is over MAX_SIDE. */
  | 'too_large';

export type ImageResult = { ok: true; image: CleanImage } | { ok: false; reason: RejectionReason };

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** Type from the first bytes, ignoring the extension and the type the browser sent. */
export function typeFromBytes(b: Uint8Array): ImageType | null {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length >= 8 && PNG_SIGNATURE.every((v, i) => b[i] === v)) return 'image/png';
  if (b.length >= 12 && ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 4) === 'WEBP') return 'image/webp';
  return null;
}

export function cleanImage(bytes: Uint8Array): ImageResult {
  const type = typeFromBytes(bytes);
  if (!type) return { ok: false, reason: 'type' };
  let r: Omit<CleanImage, 'type'> | RejectionReason;
  try {
    r = type === 'image/jpeg' ? cleanJpeg(bytes) : type === 'image/png' ? cleanPng(bytes) : cleanWebp(bytes);
  } catch {
    // Read out of bounds or something that should not happen: reject.
    return { ok: false, reason: 'structure' };
  }
  if (typeof r === 'string') return { ok: false, reason: r };
  if (r.width < 1 || r.height < 1) return { ok: false, reason: 'structure' };
  if (r.width > MAX_SIDE || r.height > MAX_SIDE) return { ok: false, reason: 'too_large' };
  return { ok: true, image: { type, ...r } };
}

// ---------------------------------------------------------------- JPEG

/** SOF markers: C0–CF except DHT (C4), JPG (C8) and DAC (CC). */
function isSof(m: number): boolean {
  return m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc;
}

function cleanJpeg(b: Uint8Array): Omit<CleanImage, 'type'> | RejectionReason {
  const out = new Output();
  out.bytes(b, 0, 2); // SOI
  let p = 2;
  let width = 0;
  let height = 0;
  let seenSof = false;
  let seenSos = false;

  for (;;) {
    if (p >= b.length || b[p] !== 0xff) return 'structure';
    // Extra 0xFF bytes before the marker are padding.
    while (p < b.length && b[p] === 0xff) p++;
    if (p >= b.length) return 'structure';
    const m = b[p]!;
    p++;

    if (m === 0xd9) {
      // EOI. Everything after this point is discarded.
      if (!seenSos) return 'structure';
      out.bytes(Uint8Array.of(0xff, 0xd9));
      return { bytes: out.join(), width: width, height: height };
    }
    if (m === 0xd8 || m === 0x00 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) return 'structure';

    if (p + 2 > b.length) return 'structure';
    const size = u16be(b, p);
    if (size < 2 || p + size > b.length) return 'structure';
    const start = p - 2; // includes the FF and the marker
    const end = p + size;
    const data = p + 2;

    let keep = false;
    if (m === 0xe0) keep = ascii(b, data, 5) === 'JFIF\0';
    else if (m === 0xe2) keep = ascii(b, data, 12) === 'ICC_PROFILE\0';
    else if (m === 0xdb || m === 0xc4 || m === 0xcc || m === 0xdd) keep = true;
    else if (isSof(m)) {
      if (seenSof || size < 8) return 'structure';
      seenSof = true;
      keep = true;
      height = u16be(b, data + 1);
      width = u16be(b, data + 3);
    } else if (m === 0xda) {
      if (!seenSof) return 'structure';
      seenSos = true;
      out.bytes(b, start, end);
      // Compressed data up to the next real marker. FF 00 is an escaped byte,
      // FF D0–D7 is a restart and FF FF is padding.
      let q = end;
      for (;;) {
        if (q + 1 >= b.length) return 'structure';
        if (b[q] === 0xff) {
          const next = b[q + 1]!;
          if (next === 0x00 || (next >= 0xd0 && next <= 0xd7)) {
            q += 2;
            continue;
          }
          if (next !== 0xff) break;
        }
        q++;
      }
      out.bytes(b, end, q);
      p = q;
      continue;
    }
    // Everything else (APP1 with EXIF/XMP, APP2 MPF, APP13, COM, APP3–15...) is dropped.
    if (keep) out.bytes(b, start, end);
    p = end;
  }
}

// ---------------------------------------------------------------- PNG

const PNG_CHUNKS = new Set(['IHDR', 'PLTE', 'tRNS', 'gAMA', 'cHRM', 'sRGB', 'iCCP', 'pHYs', 'IDAT', 'IEND']);

function cleanPng(b: Uint8Array): Omit<CleanImage, 'type'> | RejectionReason {
  const out = new Output();
  out.bytes(b, 0, 8);
  let p = 8;
  let width = 0;
  let height = 0;
  let first = true;
  let seenIdat = false;

  for (;;) {
    if (p + 12 > b.length) return 'structure';
    const size = u32be(b, p);
    const type = ascii(b, p + 4, 4);
    const end = p + 12 + size;
    if (!/^[A-Za-z]{4}$/.test(type) || end > b.length) return 'structure';
    if (crc32(b, p + 4, p + 8 + size) !== u32be(b, p + 8 + size)) return 'structure';

    if (first) {
      if (type !== 'IHDR' || size !== 13) return 'structure';
      width = u32be(b, p + 8);
      height = u32be(b, p + 12);
      first = false;
    } else if (type === 'IHDR') return 'structure';
    if (type === 'IDAT') seenIdat = true;

    if (PNG_CHUNKS.has(type)) out.bytes(b, p, end);
    p = end;
    if (type === 'IEND') {
      if (!seenIdat) return 'structure';
      return { bytes: out.join(), width: width, height: height };
    }
  }
}

// ---------------------------------------------------------------- WebP

const VP8X_ANIMATION = 0x02;
const VP8X_XMP = 0x04;
const VP8X_EXIF = 0x08;
const VP8X_ICC = 0x20;

function cleanWebp(b: Uint8Array): Omit<CleanImage, 'type'> | RejectionReason {
  const riffSize = u32le(b, 4);
  if (riffSize < 4 || 8 + riffSize > b.length) return 'structure';
  const riffEnd = 8 + riffSize; // bytes after this are discarded

  const chunks: { type: string; start: number; end: number }[] = [];
  let p = 12;
  while (p < riffEnd) {
    if (p + 8 > riffEnd) return 'structure';
    const type = ascii(b, p, 4);
    const size = u32le(b, p + 4);
    const dataEnd = p + 8 + size;
    if (dataEnd > riffEnd) return 'structure';
    // A chunk of odd size has a padding byte.
    const end = Math.min(dataEnd + (size % 2), riffEnd);
    chunks.push({ type: type, start: p, end: end });
    p = end;
  }
  if (chunks.length === 0) return 'structure';
  if (chunks.some((c) => c.type === 'ANIM' || c.type === 'ANMF')) return 'animation';

  const images = chunks.filter((c) => c.type === 'VP8 ' || c.type === 'VP8L');
  if (images.length !== 1) return 'structure';
  const image = images[0]!;
  const dimensions = bitstreamSize(b, image.type, image.start + 8, image.end);
  if (!dimensions) return 'structure';

  const out = new Output();
  const first = chunks[0]!;
  if (first.type === 'VP8X') {
    if (u32le(b, first.start + 4) < 10) return 'structure';
    const flags = b[first.start + 8]!;
    if (flags & VP8X_ANIMATION) return 'animation';
    const width = u24le(b, first.start + 12) + 1;
    const height = u24le(b, first.start + 15) + 1;
    if (width !== dimensions.width || height !== dimensions.height) return 'structure';
    const iccp = chunks.find((c) => c.type === 'ICCP');
    const alph = chunks.find((c) => c.type === 'ALPH');
    if (alph && image.type !== 'VP8 ') return 'structure';

    const vp8x = b.slice(first.start, first.start + 18);
    let newFlags = flags & ~(VP8X_EXIF | VP8X_XMP);
    if (!iccp) newFlags &= ~VP8X_ICC;
    vp8x[8] = newFlags;
    vp8x[4] = 10;
    vp8x[5] = vp8x[6] = vp8x[7] = 0;
    out.bytes(vp8x);
    // Order from the specification: VP8X, ICCP, ALPH, image.
    if (iccp && newFlags & VP8X_ICC) out.bytes(b, iccp.start, iccp.end);
    if (alph) out.bytes(b, alph.start, alph.end);
    out.bytes(b, image.start, image.end);
    return { bytes: riff(out.join()), ...dimensions };
  }
  // Simple format: the first chunk must be the image itself.
  if (first !== image) return 'structure';
  out.bytes(b, image.start, image.end);
  return { bytes: riff(out.join()), ...dimensions };
}

function bitstreamSize(
  b: Uint8Array,
  type: string,
  data: number,
  end: number,
): { width: number; height: number } | null {
  if (type === 'VP8 ') {
    // Key frame: 3 header bytes, code 9D 01 2A, then width and height (14 bits).
    if (data + 10 > end) return null;
    if ((b[data]! & 0x01) !== 0) return null; // not a key frame
    if (b[data + 3] !== 0x9d || b[data + 4] !== 0x01 || b[data + 5] !== 0x2a) return null;
    return { width: u16le(b, data + 6) & 0x3fff, height: u16le(b, data + 8) & 0x3fff };
  }
  // VP8L: signature 0x2F, then width-1 and height-1, 14 bits each.
  if (data + 5 > end || b[data] !== 0x2f) return null;
  const bits = u32le(b, data + 1);
  return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
}

function riff(body: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + body.length);
  out.set([0x52, 0x49, 0x46, 0x46], 0);
  new DataView(out.buffer).setUint32(4, 4 + body.length, true);
  out.set([0x57, 0x45, 0x42, 0x50], 8);
  out.set(body, 12);
  return out;
}

// ---------------------------------------------------------------- utilities

class Output {
  private parts: Uint8Array[] = [];
  bytes(b: Uint8Array, start = 0, end = b.length) {
    this.parts.push(b.subarray(start, end));
  }
  join(): Uint8Array {
    const total = this.parts.reduce((s, p) => s + p.length, 0);
    const out = new Uint8Array(total);
    let p = 0;
    for (const part of this.parts) {
      out.set(part, p);
      p += part.length;
    }
    return out;
  }
}

function byte(b: Uint8Array, i: number): number {
  const v = b[i];
  if (v === undefined) throw new RangeError('outside the file');
  return v;
}
function ascii(b: Uint8Array, start: number, n: number): string {
  if (start + n > b.length) return '';
  return String.fromCharCode(...b.subarray(start, start + n));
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

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(b: Uint8Array, start: number, end: number): number {
  let c = 0xffffffff;
  for (let i = start; i < end; i++) c = CRC_TABLE[(c ^ byte(b, i)) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
