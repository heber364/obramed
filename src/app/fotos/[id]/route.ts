import { readPhoto } from '../read-photo';

// GET /fotos/[id]: the full photo, only for whoever is signed in to its company.
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  return readPhoto((await params).id, 'foto');
}
