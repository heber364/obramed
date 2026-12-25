import { describe, expect, it } from 'vitest';
import {
  PHOTOS_MESSAGES,
  checkFile,
  uploadSchema,
  ownAppOrigin,
} from '@/app/(app)/obras/[id]/fotos/validation';
import { MAX_SIZE } from '@/domain/rules/photos';
import { JPEG_WITH_EXIF, ANIMATED_WEBP } from './images.fixtures';

const file = (bytes: Uint8Array | string, type = 'image/jpeg') =>
  new File([typeof bytes === 'string' ? bytes : Buffer.from(bytes)], 'foto.jpg', { type: type });

describe('upload origin', () => {
  const h = (values: Record<string, string>) => new Headers(values);
  it('accepts only an Origin equal to the request host', () => {
    expect(ownAppOrigin(h({ origin: 'https://obramed.vercel.app', host: 'obramed.vercel.app' }))).toBe(true);
    expect(
      ownAppOrigin(
        h({
          origin: 'https://obramed.vercel.app',
          host: 'interno',
          'x-forwarded-host': 'obramed.vercel.app',
        }),
      ),
    ).toBe(true);
    expect(ownAppOrigin(h({ origin: 'https://outro.site', host: 'obramed.vercel.app' }))).toBe(false);
    expect(
      ownAppOrigin(h({ origin: 'https://obramed.vercel.app.outro.site', host: 'obramed.vercel.app' })),
    ).toBe(false);
    expect(ownAppOrigin(h({ host: 'obramed.vercel.app' }))).toBe(false);
    expect(ownAppOrigin(h({ origin: 'null', host: 'obramed.vercel.app' }))).toBe(false);
  });
});

describe('upload fields', () => {
  it('requires photo and thumbnail as a file, with a size between 1 byte and 4 MB', () => {
    const ok = file('x');
    expect(uploadSchema.safeParse({ foto: ok, miniatura: ok }).success).toBe(true);
    expect(uploadSchema.safeParse({ foto: 'texto', miniatura: ok }).success).toBe(false);
    expect(uploadSchema.safeParse({ foto: ok, miniatura: null }).success).toBe(false);
    const empty = uploadSchema.safeParse({ foto: file(''), miniatura: ok });
    expect(empty.success).toBe(false);
    const large = uploadSchema.safeParse({
      foto: file(new Uint8Array(MAX_SIZE + 1)),
      miniatura: ok,
    });
    expect(large.error?.issues[0]?.message).toBe(PHOTOS_MESSAGES.grande);
  });
});

describe('check file', () => {
  it('cleans the photo and ignores the type the browser sent', async () => {
    const r = await checkFile(file(Buffer.from(JPEG_WITH_EXIF, 'base64'), 'text/html'));
    expect(r.ok && r.image).toMatchObject({ type: 'image/jpeg', width: 24, height: 16 });
  });

  it('gives a clear message for what does not get in', async () => {
    expect(await checkFile(file('<svg></svg>', 'image/jpeg'))).toEqual({
      ok: false,
      error: PHOTOS_MESSAGES.formato,
    });
    expect(await checkFile(file(Buffer.from(ANIMATED_WEBP, 'base64'), 'image/webp'))).toEqual({
      ok: false,
      error: PHOTOS_MESSAGES.animacao,
    });
  });
});
