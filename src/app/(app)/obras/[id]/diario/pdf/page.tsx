import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireSession } from '@/auth/require-session';
import { IconeRelatorio, IconeVoltar } from '@/app/icons';
import { BotaoDoPro } from '@/app/plans/pro-button';
import { planoDaTela } from '@/app/plans/load';
import { PHOTOS_PER_DAY_IN_PDF } from '@/domain/rules/diary-pdf';
import { countPdfOptions } from '@/domain/rules/pdf-options';
import { dados } from '@/infra/data';
import { dailyLog } from '@/i18n/pt-BR/daily-log';
import { isValidDate, todayInSaoPaulo } from '@/lib/dates';
import { FormularioDoPdf, type OpcaoPronta } from './pdf-form';
import { detalheDaOpcao } from './pdf-helpers';

const T = dailyLog.pdf.screen;

export const metadata = { title: dailyLog.pdf.metadataTitle };

// Tela "PDF do diário" (#74, D2-pdf-periodo e D2-pdf-pronto). Só do Pro; a
// rota do arquivo também recusa o Grátis, mesmo chamada direto.

export default async function TelaDoPdfDoDiario({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ dia?: string }>;
}) {
  const { id } = await params;
  const { dia: diaPedido } = await searchParams;
  const dia = diaPedido && isValidDate(diaPedido) ? diaPedido : todayInSaoPaulo();
  const sessao = await requireSession();
  const achado = await dados().forCompany(sessao, async (repos) => {
    const obra = await repos.projects.find(id);
    if (!obra || obra.archivedAt) return undefined;
    const plano = await planoDaTela(repos, obra.id);
    const contagem = plano.plano === 'pro' ? await countPdfOptions(repos, obra.id, dia) : undefined;
    return { obra, plano, contagem };
  });
  if (!achado) notFound();
  const { obra, plano, contagem } = achado;

  // Volta para o dia de onde veio, se ele está registrado; senão, para o diário.
  const voltar =
    contagem && contagem.dia.days > 0 ? `/obras/${obra.id}/diario/${dia}` : `/obras/${obra.id}/diario`;

  const opcoes: OpcaoPronta[] | undefined =
    contagem &&
    (['dia', 'semana', 'mes'] as const).map((escolha) => ({
      escolha,
      detalhe: detalheDaOpcao(escolha, contagem[escolha].period, contagem[escolha].days),
      fotos: contagem[escolha].photos,
    }));

  return (
    <main>
      <header className="cabecalho-tela cabecalho-tela--com-acao">
        <Link className="botao-icone" href={voltar} aria-label={dailyLog.pdf.back}>
          <IconeVoltar />
        </Link>
        <div className="cabecalho-tela__texto">
          <h1>{T.title}</h1>
          <p className="cabecalho-tela__sub">{obra.name}</p>
        </div>
      </header>

      {opcoes ? (
        <FormularioDoPdf obraId={obra.id} dia={dia} opcoes={opcoes} fotosPorDia={PHOTOS_PER_DAY_IN_PDF} />
      ) : (
        <div className="pilha">
          <div className="vazio">
            <span className="vazio__icone">
              <IconeRelatorio />
            </span>
            <p>{T.proOnly}</p>
          </div>
          <BotaoDoPro
            motivo="pdf"
            rotulo={T.title}
            icone={<IconeRelatorio />}
            testeUsado={plano.testeUsado}
            podeAssinar={plano.podeAssinar}
          />
          <Link className="botao botao--secundario" href={`/obras/${obra.id}/link-do-dono`}>
            {dailyLog.pdf.ownerLink}
          </Link>
        </div>
      )}
    </main>
  );
}
