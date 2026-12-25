import 'server-only';
import { requireSession } from '@/auth/require-session';
import { readPdfPhotos, buildPdfDiary, resolvePdfPeriod, type PdfPhoto } from '@/domain/rules/diary-pdf';
import { armazenamento } from '@/infra/storage';
import { dados } from '@/infra/data';
import { gerarPdfDoDiario, nomeDoArquivo } from '../diary-pdf';
import { MENSAGENS_DO_PDF, pedidoDoPdfDoDiario } from '../validation';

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
  const sessao = await requireSession();
  const { id } = await params;
  const busca = Object.fromEntries(new URL(request.url).searchParams);
  const pedido = pedidoDoPdfDoDiario.safeParse(busca);
  if (!pedido.success) return texto(MENSAGENS_DO_PDF.periodoInvalido, 400);

  const { periodo: escolha, dia, de, ate } = pedido.data;
  const periodo = resolvePdfPeriod({ choice: escolha, day: dia, from: de, to: ate });
  if ('error' in periodo) return texto(ERROS_DO_PERIODO[periodo.error], 400);
  const opcoes = { photos: pedido.data.fotos === '1', names: pedido.data.nomes === '1' };

  const resultado = await dados().forCompany(sessao, (repos) =>
    buildPdfDiary(repos, id, periodo, opcoes, new Date()),
  );
  if (resultado.status === 'so_pro') return texto(MENSAGENS_DO_PDF.soPro, 403);
  if (resultado.status === 'sem_obra') return texto(MENSAGENS_DO_PDF.semObra, 404);

  const { diary: diario } = resultado;
  let fotos = new Map<string, PdfPhoto>();
  if (diario.totalPhotos > 0) {
    const loja = armazenamento();
    // Sem o armazenamento ligado, o PDF sai com o quadro "Foto indisponível".
    if (loja)
      fotos = await readPdfPhotos(
        loja,
        diario.days.flatMap((d) => d.photos),
      );
  }

  const pdf = await gerarPdfDoDiario(diario, fotos);
  return new Response(Buffer.from(pdf.bytes), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${nomeDoArquivo(diario.project, periodo.fileSuffix)}"`,
      'Cache-Control': 'private, no-store',
      'X-Paginas': String(pdf.paginas),
      'X-Dias': String(diario.days.length),
      'X-Fotos': String(diario.totalPhotos),
    },
  });
}
