import type { NextConfig } from 'next';
import { LINK_HEADERS } from './src/domain/rules/owner-link';
import { previewRobotsHeaders } from './src/lib/preview';

// Cabeçalhos de segurança aplicados a todas as respostas.
// A CSP ainda permite scripts inline porque o Next.js precisa deles sem nonce.
// Trocar para CSP com nonce está registrado como próximo passo em docs/security.md.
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
  experimental: {
    // Telas da obra lembradas por 30 segundos no navegador (issue 130). Quem
    // lança uma despesa vai e volta entre Financeiro, Início e Diário, e cada
    // volta ia ao servidor de novo (o padrão do Next 16 para tela dinâmica é 0).
    // Fica só na memória da app aberta, nunca no aparelho. O que a pessoa grava
    // aparece na hora, porque as ações chamam revalidatePath; o que outra pessoa
    // da empresa lança pode levar até 30 segundos. Sair (sair() apaga o cookie
    // numa Server Action) limpa essa memória: o teste tests/e2e/troca-de-conta
    // entra com uma empresa, sai, entra com outra e confere que nada da
    // primeira aparece, nem pelo voltar.
    staleTimes: { dynamic: 30 },
  },
  async redirects() {
    return [
      { source: '/plano/testar/cartao', destination: '/plano/testar', permanent: true },
      { source: '/plano/testar/pix', destination: '/plano/testar', permanent: true },
    ];
  },
  async headers() {
    return [
      { source: '/:path*', headers: [...cabecalhosDeSeguranca, ...previewRobotsHeaders()] },
      // Página do dono da obra (#15): o token está na URL. Vem depois, então
      // vale sobre o Referrer-Policy geral.
      {
        source: '/d/:path*',
        headers: Object.entries(LINK_HEADERS).map(([key, value]) => ({ key, value })),
      },
    ];
  },
};

export default nextConfig;
