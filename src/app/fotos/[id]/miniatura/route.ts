import { readPhoto } from '../../read-photo';

// GET /fotos/[id]/miniatura: the 400 px version for the grid.
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  return readPhoto((await params).id, 'miniatura');
}
