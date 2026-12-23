import type { Metadata, Viewport } from 'next';
import { Barlow, Barlow_Semi_Condensed } from 'next/font/google';
import './globals.css';
import { tema } from './theme';

// Fontes da identidade Sinalização (docs/design.md): Barlow no texto e
// Barlow Semi Condensed nos títulos, botões e números grandes. O next/font
// baixa as fontes no build e as serve do próprio app: o celular não fala com
// o Google, e o texto não "pula" quando a fonte carrega. Só os pesos usados.
const fonteBase = Barlow({
  subsets: ['latin'],
  weight: ['400', '600', '700'],
  display: 'swap',
  variable: '--fonte-carregada',
});
const fonteTitulo = Barlow_Semi_Condensed({
  subsets: ['latin'],
  weight: ['700', '800'],
  display: 'swap',
  variable: '--fonte-titulo-carregada',
});

export const metadata: Metadata = {
  title: 'OBRAMED',
  description: 'Gestão de obras no celular',
  applicationName: 'OBRAMED',
  appleWebApp: { capable: true, title: 'OBRAMED', statusBarStyle: 'default' },
};

// viewportFit 'cover': sem isto, o iPhone dá 0 para env(safe-area-inset-*) e
// a barra flutuante encosta no fundo da tela, embaixo da barrinha do sistema.
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: tema.corPrimaria,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={`${fonteBase.variable} ${fonteTitulo.variable}`}>
      <body>{children}</body>
    </html>
  );
}
