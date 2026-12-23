import { lerFoto } from '../read-photo';

// GET /fotos/[id]: a foto inteira, só para quem está logado na empresa dela.
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  return lerFoto((await params).id, 'foto');
}
