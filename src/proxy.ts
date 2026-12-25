import { NextResponse, type NextRequest } from 'next/server';
import { clientIp } from '@/auth/ip';
import { CABECALHOS_DO_LINK, visitaDentroDoLimite, type Visita } from '@/domain/rules/owner-link';
import { dados } from '@/infra/data';

// Per-IP limit for the owner page (issue 15). Runs before any response on
// /d/*, including invalid links and preview images, so that anyone testing
// tokens in bulk cannot reach the database beyond the limit. Page and preview
// count together; photos count separately (src/domain/rules/owner-link.ts).

export const config = { matcher: '/d/:path*' };

const WAIT_PATH = '/d/espera';

export async function proxy(request: NextRequest): Promise<NextResponse> {
  const { pathname } = request.nextUrl;
  if (pathname === WAIT_PATH) return NextResponse.next();
  const visit: Visita = /^\/d\/[^/]+\/foto\//.test(pathname) ? 'foto' : 'pagina';
  const withinLimit = await visitaDentroDoLimite(
    dados().tentativasLogin,
    clientIp(request.headers),
    new Date(),
    visit,
  );
  if (withinLimit) return NextResponse.next();
  if (visit === 'foto') {
    return new NextResponse('Muitas visitas em pouco tempo.', {
      status: 429,
      headers: { ...CABECALHOS_DO_LINK, 'Content-Type': 'text/plain; charset=utf-8', 'Retry-After': '60' },
    });
  }
  // The "Too many visits" screen with HTTP 429; the browser address stays the
  // link's, so "Try again" is just a reload.
  return NextResponse.rewrite(new URL(WAIT_PATH, request.url), {
    status: 429,
    headers: { 'Retry-After': '60' },
  });
}
