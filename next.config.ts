import type { NextConfig } from 'next';
import { CABECALHOS_DO_LINK } from './src/dominio/regras/link-do-dono';

// Cabeçalhos de segurança aplicados a todas as respostas.
// A CSP ainda permite scripts inline porque o Next.js precisa deles sem nonce.
// Trocar para CSP com nonce está registrado como próximo passo em docs/seguranca.md.
const cabecalhosDeSeguranca = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(self), geolocation=(), microphone=()' },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
  {
    key: 'Content-Security-Policy',
    value: [
      "default-src 'self'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
      "object-src 'none'",
      "img-src 'self' data: blob:",
      "style-src 'self' 'unsafe-inline'",
      "script-src 'self' 'unsafe-inline'" + (process.env.NODE_ENV === 'development' ? " 'unsafe-eval'" : ''),
      "connect-src 'self'",
    ].join('; '),
  },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Pacotes que o servidor carrega do node_modules em vez de empacotar. O pdfkit
  // lê as fontes padrão do próprio pacote (relatório em PDF, #12).
  serverExternalPackages: ['@node-rs/argon2', 'pdfkit'],
  async headers() {
    return [
      { source: '/:path*', headers: cabecalhosDeSeguranca },
      // Página do dono da obra (#15): o token está na URL. Vem depois, então
      // vale sobre o Referrer-Policy geral.
      {
        source: '/d/:path*',
        headers: Object.entries(CABECALHOS_DO_LINK).map(([key, value]) => ({ key, value })),
      },
    ];
  },
};

export default nextConfig;
