import { NextResponse, type NextRequest } from 'next/server';
import { ipDoCliente } from '@/auth/ip';
import { CABECALHOS_DO_LINK, visitaDentroDoLimite, type Visita } from '@/domain/rules/owner-link';
import { dados } from '@/infra/data';

// Limite por IP da página do dono (#15). Roda antes de qualquer resposta em
// /d/*, inclusive link inválido e imagem de prévia, para quem testa tokens em
// massa não chegar ao banco além do limite. Página e prévia contam juntas;
// fotos contam à parte (src/domain/rules/owner-link.ts).

export const config = { matcher: '/d/:path*' };

const ESPERA = '/d/espera';

export async function proxy(pedido: NextRequest): Promise<NextResponse> {
  const { pathname } = pedido.nextUrl;
  if (pathname === ESPERA) return NextResponse.next();
  const visita: Visita = /^\/d\/[^/]+\/foto\//.test(pathname) ? 'foto' : 'pagina';
  const cabe = await visitaDentroDoLimite(
    dados().tentativasLogin,
    ipDoCliente(pedido.headers),
    new Date(),
    visita,
  );
  if (cabe) return NextResponse.next();
  if (visita === 'foto') {
    return new NextResponse('Muitas visitas em pouco tempo.', {
      status: 429,
      headers: { ...CABECALHOS_DO_LINK, 'Content-Type': 'text/plain; charset=utf-8', 'Retry-After': '60' },
    });
  }
  // A tela "Muitas visitas" com HTTP 429; o endereço no navegador continua o
  // do link, então "Tentar de novo" é só recarregar.
  return NextResponse.rewrite(new URL(ESPERA, pedido.url), {
    status: 429,
    headers: { 'Retry-After': '60' },
  });
}
