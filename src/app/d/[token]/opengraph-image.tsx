import { ImageResponse } from 'next/og';
import { coresDoPdf } from '@/app/theme';
import { ownerPage as T } from '@/i18n/pt-BR/owner-link';
import { obraDoToken } from './read';

// Prévia do link no WhatsApp (#15). Só o nome da obra: sem valores, %, fotos
// ou endereço, porque a prévia fica salva na conversa de quem recebe. Link
// inválido dá a prévia genérica, sem nome.

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const alt = T.preview.alt;
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

const { tinta, destaque, textoSobreTinta } = coresDoPdf;

export default async function Previa({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const obra = await obraDoToken(token);
  const nome = obra?.project;

  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        background: tinta,
        color: textoSobreTinta,
        position: 'relative',
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', padding: '72px 80px 0', maxWidth: 940 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 20, fontSize: 40, fontWeight: 800 }}>
          <div style={{ width: 44, height: 44, background: destaque }} />
          {T.brand}
        </div>
        <div style={{ marginTop: 72, fontSize: 40, fontWeight: 700, color: destaque }}>
          {nome ? T.preview.withName : T.preview.generic}
        </div>
        {nome && (
          <div
            style={{ marginTop: 16, fontSize: nome.length > 28 ? 72 : 96, fontWeight: 800, lineHeight: 1.05 }}
          >
            {nome}
          </div>
        )}
      </div>
      <div
        style={{
          position: 'absolute',
          right: 0,
          top: 0,
          bottom: 24,
          width: 160,
          background: `repeating-linear-gradient(135deg, ${destaque} 0 32px, ${tinta} 32px 64px)`,
        }}
      />
      <div style={{ height: 24, background: destaque }} />
    </div>,
    size,
  );
}
