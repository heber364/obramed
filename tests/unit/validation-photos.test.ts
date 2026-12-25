import { describe, expect, it } from 'vitest';
import {
  PHOTOS_MESSAGES,
  checkFile,
  uploadSchema,
  ownAppOrigin,
} from '@/app/(app)/obras/[id]/fotos/validation';
import { MAX_SIZE } from '@/domain/rules/photos';
import { JPEG_COM_EXIF, WEBP_ANIMADO } from './images.fixtures';

const arquivo = (bytes: Uint8Array | string, tipo = 'image/jpeg') =>
  new File([typeof bytes === 'string' ? bytes : Buffer.from(bytes)], 'foto.jpg', { type: tipo });

describe('origem do envio', () => {
  const h = (valores: Record<string, string>) => new Headers(valores);
  it('aceita só Origin igual ao host do pedido', () => {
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

describe('campos do envio', () => {
  it('exige foto e miniatura como arquivo, com tamanho entre 1 byte e 4 MB', () => {
    const ok = arquivo('x');
    expect(uploadSchema.safeParse({ foto: ok, miniatura: ok }).success).toBe(true);
    expect(uploadSchema.safeParse({ foto: 'texto', miniatura: ok }).success).toBe(false);
    expect(uploadSchema.safeParse({ foto: ok, miniatura: null }).success).toBe(false);
    const vazio = uploadSchema.safeParse({ foto: arquivo(''), miniatura: ok });
    expect(vazio.success).toBe(false);
    const grande = uploadSchema.safeParse({
      foto: arquivo(new Uint8Array(MAX_SIZE + 1)),
      miniatura: ok,
    });
    expect(grande.error?.issues[0]?.message).toBe(PHOTOS_MESSAGES.grande);
  });
});

describe('conferir arquivo', () => {
  it('limpa a foto e ignora o tipo que o navegador mandou', async () => {
    const r = await checkFile(arquivo(Buffer.from(JPEG_COM_EXIF, 'base64'), 'text/html'));
    expect(r.ok && r.image).toMatchObject({ type: 'image/jpeg', width: 24, height: 16 });
  });

  it('dá mensagem clara para o que não entra', async () => {
    expect(await checkFile(arquivo('<svg></svg>', 'image/jpeg'))).toEqual({
      ok: false,
      error: PHOTOS_MESSAGES.formato,
    });
    expect(await checkFile(arquivo(Buffer.from(WEBP_ANIMADO, 'base64'), 'image/webp'))).toEqual({
      ok: false,
      error: PHOTOS_MESSAGES.animacao,
    });
  });
});
