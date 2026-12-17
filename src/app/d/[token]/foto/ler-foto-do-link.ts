import 'server-only';
import { CABECALHOS_DO_LINK } from '@/dominio/regras/link-do-dono';
import { armazenamento } from '@/infra/armazenamento';
import { dados } from '@/infra/dados';
import { hashDoToken } from '../ler';

// Foto da página do dono (#15): o banco confere que o link vale e que a foto é
// da obra daquele link. A página não recebe chave nem endereço do armazenamento.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function naoAchou(): Response {
  return new Response('Foto não encontrada.', {
    status: 404,
    headers: { ...CABECALHOS_DO_LINK, 'Content-Type': 'text/plain; charset=utf-8' },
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
  const foto = await dados().publico.fotoDoLink(hash, id);
  if (!foto) return naoAchou();
  const objeto = await loja.ler(versao === 'foto' ? foto.chave : foto.chaveMiniatura);
  if (!objeto) return naoAchou();
  return new Response(objeto.bytes, {
    headers: {
      ...CABECALHOS_DO_LINK,
      'Content-Type': versao === 'foto' ? foto.tipo : foto.tipoMiniatura,
      'Content-Length': String(objeto.tamanho),
      'Content-Disposition': 'inline',
    },
  });
}
