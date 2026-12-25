import type { MetadataRoute } from 'next';
import { theme } from './theme';

// PWA manifest: lets OBRAMED be installed on the phone home screen.
// The service worker (offline use) is left for after the MVP, because offline
// caching of project data needs care so it does not leave one account's data
// on the device after logout.
// "Stencil OB" icon (issue 68): yellow OB letters on ink. The maskable ones
// keep the letters in the safe zone, because Android crops the icon.
// Favicon (icon.svg and favicon.ico) and iPhone icon (apple-icon.png) live in
// src/app and Next finds them by the naming convention.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'OBRAMED',
    short_name: 'OBRAMED',
    description: 'Gestão de obras no celular',
    start_url: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: theme.corFundo,
    theme_color: theme.corPrimaria,
    lang: 'pt-BR',
    icons: [
      { src: '/icones/icone-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icones/icone-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icones/icone-maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
      { src: '/icones/icone-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
