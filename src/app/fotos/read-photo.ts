import 'server-only';
import { requireSession } from '@/auth/require-session';
import { photoToRead } from '@/domain/rules/photos';
import { storage } from '@/infra/storage';
import { data } from '@/infra/data';

// Reading photos through the app itself (issue 13): authorization runs on every
// read, the screen receives no key or storage address, and the CSP
// (img-src 'self') stays as it is.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function notFound(): Response {
  return new Response('Foto não encontrada.', {
    status: 404,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

export async function readPhoto(id: string, version: 'foto' | 'miniatura'): Promise<Response> {
  const session = await requireSession();
  if (!UUID.test(id)) return notFound();
  const store = storage();
  if (!store) return notFound();
  const file = await data().forCompany(session, (repos) => photoToRead(repos, id));
  if (!file) return notFound();
  const object = await store.read(version === 'foto' ? file.key : file.thumbnailKey);
  if (!object) return notFound();
  return new Response(object.bytes, {
    headers: {
      // O tipo é o conferido pelos bytes no envio, guardado no banco.
      'Content-Type': version === 'foto' ? file.type : file.thumbnailType,
      'Content-Length': String(object.size),
      'X-Content-Type-Options': 'nosniff',
      // Never a shared cache: the response belongs to one company only.
      'Cache-Control': 'private, no-store',
      'Content-Disposition': 'inline',
    },
  });
}
