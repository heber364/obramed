import 'server-only';
import { exigirSessao } from '@/auth/exigir-sessao';
import { fotoParaLer } from '@/dominio/regras/fotos';
import { armazenamento } from '@/infra/armazenamento';
import { dados } from '@/infra/dados';

// Leitura das fotos pela própria app (#13): a autorização roda em toda
// leitura, a tela não recebe chave nem endereço do armazenamento, e a CSP
// (img-src 'self') fica como está.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function naoAchou(): Response {
  return new Response('Foto não encontrada.', {
    status: 404,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

export async function lerFoto(id: string, versao: 'foto' | 'miniatura'): Promise<Response> {
  const sessao = await exigirSessao();
  if (!UUID.test(id)) return naoAchou();
  const loja = armazenamento();
  if (!loja) return naoAchou();
  const arquivo = await dados().naEmpresa(sessao, (repos) => fotoParaLer(repos, id));
  if (!arquivo) return naoAchou();
  const objeto = await loja.ler(versao === 'foto' ? arquivo.chave : arquivo.chaveMiniatura);
  if (!objeto) return naoAchou();
  return new Response(objeto.bytes, {
    headers: {
      // O tipo é o conferido pelos bytes no envio, guardado no banco.
      'Content-Type': versao === 'foto' ? arquivo.tipo : arquivo.tipoMiniatura,
      'Content-Length': String(objeto.tamanho),
      'X-Content-Type-Options': 'nosniff',
      // Nunca cache compartilhado: a resposta é de uma empresa só.
      'Cache-Control': 'private, no-store',
      'Content-Disposition': 'inline',
    },
  });
}
