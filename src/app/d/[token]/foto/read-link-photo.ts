import 'server-only';
import { LINK_HEADERS } from '@/domain/rules/owner-link';
import { armazenamento } from '@/infra/storage';
import { dados } from '@/infra/data';
import { hashDoToken } from '../read';

// Foto da página do dono (#15): o banco confere que o link vale e que a foto é
// da obra daquele link. A página não recebe chave nem endereço do armazenamento.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function naoAchou(): Response {
  return new Response('Foto não encontrada.', {
    status: 404,
    headers: { ...LINK_HEADERS, 'Content-Type': 'text/plain; charset=utf-8' },
  });
}

export async function lerFotoDoLink(
  token: string,
  id: string,
  versao: 'foto' | 'miniatura',
): Promise<Response> {
  const hash = hashDoToken(token);
  if (!hash || !UUID.test(id)) return naoAchou();
  const loja = armazenamento();
  if (!loja) return naoAchou();
  const foto = await dados().publicReader.photoForLink(hash, id);
  if (!foto) return naoAchou();
  const objeto = await loja.read(versao === 'foto' ? foto.key : foto.thumbnailKey);
  if (!objeto) return naoAchou();
  return new Response(objeto.bytes, {
    headers: {
      ...LINK_HEADERS,
      'Content-Type': versao === 'foto' ? foto.type : foto.thumbnailType,
      'Content-Length': String(objeto.size),
      'Content-Disposition': 'inline',
    },
  });
}
