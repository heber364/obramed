import { NextResponse, type NextRequest } from 'next/server';

// Volta do Asaas (#79). O Asaas devolve a pessoa com ?pagamento=feito,
// cancelado ou expirado. Isso só escolhe o aviso do Início: quem muda o
// plano é o webhook, que confere tudo na API do Asaas.
export function GET(request: NextRequest) {
  const feito = request.nextUrl.searchParams.get('pagamento') === 'feito';
  const destino = new URL(`/obras?plano=${feito ? 'feito' : 'sem-concluir'}`, request.nextUrl.origin);
  return NextResponse.redirect(destino, 303);
}
