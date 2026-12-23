import { lerFoto } from '../../read-photo';

// GET /fotos/[id]/miniatura: a versão de 400 px da grade.
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  return lerFoto((await params).id, 'miniatura');
}
