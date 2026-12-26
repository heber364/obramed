import { ImageResponse } from 'next/og';
import { pdfColors } from '@/app/theme';
import { ownerPage as T } from '@/i18n/pt-BR/owner-link';
import { tokenProject } from './read';

// Link preview on WhatsApp (issue 15). Only the project name: no amounts, %, photos
// or address, because the preview stays saved in the receiver's chat. An invalid
// link gives the generic preview, with no name.

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const alt = T.preview.alt;
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

const { tinta: ink, destaque: highlight, textoSobreTinta: textOnInk } = pdfColors;

export default async function Preview({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const project = await tokenProject(token);
  const name = project?.project;

  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        background: ink,
        color: textOnInk,
        position: 'relative',
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', padding: '72px 80px 0', maxWidth: 940 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 20, fontSize: 40, fontWeight: 800 }}>
          <div style={{ width: 44, height: 44, background: highlight }} />
          {T.brand}
        </div>
        <div style={{ marginTop: 72, fontSize: 40, fontWeight: 700, color: highlight }}>
          {name ? T.preview.withName : T.preview.generic}
        </div>
        {name && (
          <div
            style={{ marginTop: 16, fontSize: name.length > 28 ? 72 : 96, fontWeight: 800, lineHeight: 1.05 }}
          >
            {name}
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
          background: `repeating-linear-gradient(135deg, ${highlight} 0 32px, ${ink} 32px 64px)`,
        }}
      />
      <div style={{ height: 24, background: highlight }} />
    </div>,
    size,
  );
}
