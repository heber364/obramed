import type { MetadataRoute } from 'next';
import { tema } from './theme';

// Manifesto do PWA: permite instalar o OBRAMED na tela inicial do celular.
// O service worker (uso offline) fica para depois do MVP, porque cache
// offline de dados de obra precisa de cuidado para não deixar dados de uma
// conta no aparelho depois do logout.
// Ícone "Estêncil OB" (issue #68): letras OB amarelas sobre a tinta. Os
// maskable deixam as letras na zona segura, porque o Android recorta o ícone.
// Favicon (icon.svg e favicon.ico) e ícone do iPhone (apple-icon.png) ficam em
// src/app e o Next os acha pela convenção de nomes.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'OBRAMED',
    short_name: 'OBRAMED',
    description: 'Gestão de obras no celular',
    start_url: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: tema.corFundo,
    theme_color: tema.corPrimaria,
    lang: 'pt-BR',
    icons: [
      { src: '/icones/icone-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icones/icone-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icones/icone-maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
      { src: '/icones/icone-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
