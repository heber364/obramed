import type { Metadata, Viewport } from 'next';
import './globais.css';

export const metadata: Metadata = {
  title: 'OBRAMED',
  description: 'Gestão de obras no celular',
  applicationName: 'OBRAMED',
  appleWebApp: { capable: true, title: 'OBRAMED', statusBarStyle: 'default' },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#1f6f50',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
