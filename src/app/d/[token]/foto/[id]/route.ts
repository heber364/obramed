import { lerFotoDoLink } from '../ler-foto-do-link';

// GET /d/[token]/foto/[id]: a foto inteira, para quem tem o link da obra.
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(_pedido: Request, { params }: { params: Promise<{ token: string; id: string }> }) {
  const { token, id } = await params;
  return lerFotoDoLink(token, id, 'foto');
}
