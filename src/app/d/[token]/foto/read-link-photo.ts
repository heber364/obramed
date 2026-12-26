import 'server-only';
import { LINK_HEADERS } from '@/domain/rules/owner-link';
import { storage } from '@/infra/storage';
import { data } from '@/infra/data';
import { hashOfToken } from '../read';

// Photo on the owner page (issue 15): the database checks that the link is valid and the photo
// belongs to that link's project. The page receives no key or storage address.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function notFound(): Response {
  return new Response('Foto não encontrada.', {
    status: 404,
    headers: { ...LINK_HEADERS, 'Content-Type': 'text/plain; charset=utf-8' },
  });
}

export async function readLinkPhoto(
  token: string,
  id: string,
  version: 'foto' | 'miniatura',
): Promise<Response> {
  const hash = hashOfToken(token);
  if (!hash || !UUID.test(id)) return notFound();
  const store = storage();
  if (!store) return notFound();
  const photo = await data().publicReader.photoForLink(hash, id);
  if (!photo) return notFound();
  const object = await store.read(version === 'foto' ? photo.key : photo.thumbnailKey);
  if (!object) return notFound();
  return new Response(object.bytes, {
    headers: {
      ...LINK_HEADERS,
      'Content-Type': version === 'foto' ? photo.type : photo.thumbnailType,
      'Content-Length': String(object.size),
      'Content-Disposition': 'inline',
    },
  });
}
