import { describe, expect, it } from 'vitest';
import {
  MENSAGENS_DAS_FOTOS,
  conferirArquivo,
  envioSchema,
  origemDaPropriaApp,
} from '@/app/(app)/obras/[id]/fotos/validacao';
import { TAMANHO_MAXIMO } from '@/dominio/regras/fotos';
import { JPEG_COM_EXIF, WEBP_ANIMADO } from './imagens.fixtures';

const arquivo = (bytes: Uint8Array | string, tipo = 'image/jpeg') =>
  new File([typeof bytes === 'string' ? bytes : Buffer.from(bytes)], 'foto.jpg', { type: tipo });

describe('origem do envio', () => {
  const h = (valores: Record<string, string>) => new Headers(valores);
  it('aceita só Origin igual ao host do pedido', () => {
    expect(origemDaPropriaApp(h({ origin: 'https://obramed.vercel.app', host: 'obramed.vercel.app' }))).toBe(
      true,
    );
    expect(
      origemDaPropriaApp(
        h({
          origin: 'https://obramed.vercel.app',
          host: 'interno',
          'x-forwarded-host': 'obramed.vercel.app',
        }),
      ),
    ).toBe(true);
    expect(origemDaPropriaApp(h({ origin: 'https://outro.site', host: 'obramed.vercel.app' }))).toBe(false);
    expect(
      origemDaPropriaApp(h({ origin: 'https://obramed.vercel.app.outro.site', host: 'obramed.vercel.app' })),
    ).toBe(false);
    expect(origemDaPropriaApp(h({ host: 'obramed.vercel.app' }))).toBe(false);
    expect(origemDaPropriaApp(h({ origin: 'null', host: 'obramed.vercel.app' }))).toBe(false);
  });
});

describe('campos do envio', () => {
  it('exige foto e miniatura como arquivo, com tamanho entre 1 byte e 4 MB', () => {
    const ok = arquivo('x');
    expect(envioSchema.safeParse({ foto: ok, miniatura: ok }).success).toBe(true);
    expect(envioSchema.safeParse({ foto: 'texto', miniatura: ok }).success).toBe(false);
    expect(envioSchema.safeParse({ foto: ok, miniatura: null }).success).toBe(false);
    const vazio = envioSchema.safeParse({ foto: arquivo(''), miniatura: ok });
    expect(vazio.success).toBe(false);
    const grande = envioSchema.safeParse({
      foto: arquivo(new Uint8Array(TAMANHO_MAXIMO + 1)),
      miniatura: ok,
    });
    expect(grande.error?.issues[0]?.message).toBe(MENSAGENS_DAS_FOTOS.grande);
  });
});

describe('conferir arquivo', () => {
  it('limpa a foto e ignora o tipo que o navegador mandou', async () => {
    const r = await conferirArquivo(arquivo(Buffer.from(JPEG_COM_EXIF, 'base64'), 'text/html'));
    expect(r.ok && r.imagem).toMatchObject({ tipo: 'image/jpeg', largura: 24, altura: 16 });
  });

  it('dá mensagem clara para o que não entra', async () => {
    expect(await conferirArquivo(arquivo('<svg></svg>', 'image/jpeg'))).toEqual({
      ok: false,
      erro: MENSAGENS_DAS_FOTOS.formato,
    });
    expect(await conferirArquivo(arquivo(Buffer.from(WEBP_ANIMADO, 'base64'), 'image/webp'))).toEqual({
      ok: false,
      erro: MENSAGENS_DAS_FOTOS.animacao,
    });
  });
});
