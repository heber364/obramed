import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireSession } from '@/auth/require-session';
import { IconeRelatorio, IconeVoltar } from '@/app/icons';
import { BotaoDoPro } from '@/app/plans/pro-button';
import { planoDaTela } from '@/app/plans/load';
import { FOTOS_POR_DIA_NO_PDF } from '@/domain/rules/diary-pdf';
import { contarOpcoesDoPdf } from '@/domain/rules/pdf-options';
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
  const achado = await dados().naEmpresa(sessao, async (repos) => {
    const obra = await repos.obras.buscar(id);
    if (!obra || obra.arquivadaEm) return undefined;
    const plano = await planoDaTela(repos, obra.id);
    const contagem = plano.plano === 'pro' ? await contarOpcoesDoPdf(repos, obra.id, dia) : undefined;
    return { obra, plano, contagem };
  });
  if (!achado) notFound();
  const { obra, plano, contagem } = achado;

  // Volta para o dia de onde veio, se ele está registrado; senão, para o diário.
  const voltar =
    contagem && contagem.dia.dias > 0 ? `/obras/${obra.id}/diario/${dia}` : `/obras/${obra.id}/diario`;

  const opcoes: OpcaoPronta[] | undefined =
    contagem &&
    (['dia', 'semana', 'mes'] as const).map((escolha) => ({
      escolha,
      detalhe: detalheDaOpcao(escolha, contagem[escolha].periodo, contagem[escolha].dias),
      fotos: contagem[escolha].fotos,
    }));

  return (
    <main>
      <header className="cabecalho-tela cabecalho-tela--com-acao">
        <Link className="botao-icone" href={voltar} aria-label={dailyLog.pdf.back}>
          <IconeVoltar />
        </Link>
        <div className="cabecalho-tela__texto">
          <h1>{T.title}</h1>
          <p className="cabecalho-tela__sub">{obra.nome}</p>
        </div>
      </header>

      {opcoes ? (
        <FormularioDoPdf obraId={obra.id} dia={dia} opcoes={opcoes} fotosPorDia={FOTOS_POR_DIA_NO_PDF} />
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
