import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import './globais.css';
import { tema } from './tema';

// Fonte provisória até o design escolher a definitiva. O next/font baixa a
// fonte no build e a serve do próprio app: o celular não fala com o Google,
// e o texto não "pula" quando a fonte carrega.
const fonteBase = Inter({ subsets: ['latin'], display: 'swap', variable: '--fonte-carregada' });

export const metadata: Metadata = {
  title: 'OBRAMED',
  description: 'Gestão de obras no celular',
  applicationName: 'OBRAMED',
  appleWebApp: { capable: true, title: 'OBRAMED', statusBarStyle: 'default' },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: tema.corPrimaria,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={fonteBase.variable}>
      <body>{children}</body>
    </html>
  );
}
