import 'server-only';
import { exigirSessao } from '@/auth/exigir-sessao';
import {
  lerFotosDoPdf,
  montarDiarioEmPdf,
  resolverPeriodoDoPdf,
  type FotoParaOPdf,
} from '@/dominio/regras/diario-em-pdf';
import { armazenamento } from '@/infra/armazenamento';
import { dados } from '@/infra/dados';
import { gerarPdfDoDiario, nomeDoArquivo } from '../pdf-do-diario';
import { MENSAGENS_DO_PDF, pedidoDoPdfDoDiario } from '../validacao';

// GET /obras/[id]/diario/pdf/arquivo?periodo=dia|semana|mes|datas&dia=&de=&ate=&fotos=1&nomes=1
// Gera o PDF do diário no servidor (#74), só com dados da empresa da sessão.
// Só do Pro: o Grátis recebe 403 mesmo chamando a rota direto. Obra de outra
// empresa, arquivada ou que não existe dão o mesmo 404.

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
// As fotos pesam: dá tempo de ler até 124 miniaturas e montar o PDF.
export const maxDuration = 60;

function texto(mensagem: string, status: number): Response {
  return new Response(mensagem, {
    status,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

const ERROS_DO_PERIODO = {
  'datas-invalidas': MENSAGENS_DO_PDF.periodoInvalido,
  'datas-invertidas': MENSAGENS_DO_PDF.periodoInvertido,
  'periodo-longo': MENSAGENS_DO_PDF.periodoLongo,
} as const;

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const sessao = await exigirSessao();
  const { id } = await params;
  const busca = Object.fromEntries(new URL(request.url).searchParams);
  const pedido = pedidoDoPdfDoDiario.safeParse(busca);
  if (!pedido.success) return texto(MENSAGENS_DO_PDF.periodoInvalido, 400);

  const { periodo: escolha, dia, de, ate } = pedido.data;
  const periodo = resolverPeriodoDoPdf({ escolha, dia, de, ate });
  if ('erro' in periodo) return texto(ERROS_DO_PERIODO[periodo.erro], 400);
  const opcoes = { fotos: pedido.data.fotos === '1', nomes: pedido.data.nomes === '1' };

  const resultado = await dados().naEmpresa(sessao, (repos) =>
    montarDiarioEmPdf(repos, id, periodo, opcoes, new Date()),
  );
  if (resultado.situacao === 'so_pro') return texto(MENSAGENS_DO_PDF.soPro, 403);
  if (resultado.situacao === 'sem_obra') return texto(MENSAGENS_DO_PDF.semObra, 404);

  const { diario } = resultado;
  let fotos = new Map<string, FotoParaOPdf>();
  if (diario.totalDeFotos > 0) {
    const loja = armazenamento();
    // Sem o armazenamento ligado, o PDF sai com o quadro "Foto indisponível".
    if (loja)
      fotos = await lerFotosDoPdf(
        loja,
        diario.dias.flatMap((d) => d.fotos),
      );
  }

  const pdf = await gerarPdfDoDiario(diario, fotos);
  return new Response(Buffer.from(pdf.bytes), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${nomeDoArquivo(diario.obra, periodo.sufixoDoArquivo)}"`,
      'Cache-Control': 'private, no-store',
      'X-Paginas': String(pdf.paginas),
      'X-Dias': String(diario.dias.length),
      'X-Fotos': String(diario.totalDeFotos),
    },
  });
}
