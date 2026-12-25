import { NextResponse, type NextRequest } from 'next/server';

// Return from Asaas (issue 79). Asaas sends the person back with ?pagamento=feito,
// cancelado or expirado. This only picks the Home notice: the webhook is what
// changes the plan, and it checks everything in the Asaas API.
export function GET(request: NextRequest) {
  const done = request.nextUrl.searchParams.get('pagamento') === 'feito';
  const destination = new URL(`/obras?plano=${done ? 'feito' : 'sem-concluir'}`, request.nextUrl.origin);
  return NextResponse.redirect(destination, 303);
}
