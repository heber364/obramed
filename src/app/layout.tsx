import type { Metadata, Viewport } from 'next';
import { Barlow, Barlow_Semi_Condensed } from 'next/font/google';
import './globals.css';
import { PreviewBanner } from './preview-banner';
import { theme } from './theme';

// Fonts of the Sinalização identity (docs/design.md): Barlow for text and
// Barlow Semi Condensed for titles, buttons and big numbers. next/font
// downloads the fonts at build time and serves them from the app itself: the phone does not talk
// to Google, and the text does not "jump" when the font loads. Only the weights used.
const baseFont = Barlow({
  subsets: ['latin'],
  weight: ['400', '600', '700'],
  display: 'swap',
  variable: '--fonte-carregada',
});
const titleFont = Barlow_Semi_Condensed({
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

// viewportFit 'cover': without it, the iPhone gives 0 for env(safe-area-inset-*) and
// the floating bar touches the bottom of the screen, under the system bar.
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: theme.corPrimaria,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={`${baseFont.variable} ${titleFont.variable}`}>
      <body>
        <PreviewBanner />
        {children}
      </body>
    </html>
  );
}
