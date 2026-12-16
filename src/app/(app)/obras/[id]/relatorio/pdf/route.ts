import 'server-only';
import { exigirSessao } from '@/auth/exigir-sessao';
import { relatorioDaObra } from '@/dominio/regras/relatorio';
import { dados } from '@/infra/dados';
import { hojeEmSaoPaulo } from '@/lib/datas';
import { gerarPdfFinanceiro } from '../pdf-financeiro';
import { pedidoDoRelatorio } from '../validacao';

// GET /obras/[id]/relatorio/pdf?periodo=mes|mes-anterior|inicio|datas&de=&ate=
// Gera o PDF no servidor, só com dados da empresa da sessão (issue #12). Obra
// de outra empresa, arquivada ou que não existe dão o mesmo 404.

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function texto(mensagem: string, status: number): Response {
  return new Response(mensagem, {
    status,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const sessao = await exigirSessao();
  const { id } = await params;
  const busca = Object.fromEntries(new URL(request.url).searchParams);
  const pedido = pedidoDoRelatorio.safeParse(busca);
  if (!pedido.success) return texto('Período inválido.', 400);

  const { periodo: escolha, de, ate } = pedido.data;
  const achado = await dados().naEmpresa(sessao, (repos) =>
    relatorioDaObra(repos, id, { escolha, de, ate }, hojeEmSaoPaulo(), new Date()),
  );
  if (!achado) return texto('Essa obra não está mais aqui.', 404);
  if ('erro' in achado) return texto('Período inválido.', 400);

  const pdf = await gerarPdfFinanceiro(achado.relatorio);
  const nome = `obramed-relatorio-${achado.periodo.sufixoDoArquivo}.pdf`;
  return new Response(Buffer.from(pdf.bytes), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${nome}"`,
      'Cache-Control': 'private, no-store',
      'X-Paginas': String(pdf.paginas),
    },
  });
}
