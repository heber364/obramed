import { readLinkPhoto } from '../../read-link-photo';

// GET /d/[token]/foto/[id]/miniatura: the thumbnail, for whoever has the project link.
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(_pedido: Request, { params }: { params: Promise<{ token: string; id: string }> }) {
  const { token, id } = await params;
  return readLinkPhoto(token, id, 'miniatura');
}
