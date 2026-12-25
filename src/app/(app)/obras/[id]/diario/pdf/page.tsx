import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireSession } from '@/auth/require-session';
import { IconeRelatorio, IconeVoltar } from '@/app/icons';
import { BotaoDoPro } from '@/app/plans/pro-button';
import { planoDaTela } from '@/app/plans/load';
import { PHOTOS_PER_DAY_IN_PDF } from '@/domain/rules/diary-pdf';
import { countPdfOptions } from '@/domain/rules/pdf-options';
import { data } from '@/infra/data';
import { dailyLog } from '@/i18n/pt-BR/daily-log';
import { isValidDate, todayInSaoPaulo } from '@/lib/dates';
import { PdfForm, type ReadyOption } from './pdf-form';
import { optionDetail } from './pdf-helpers';

const T = dailyLog.pdf.screen;

export const metadata = { title: dailyLog.pdf.metadataTitle };

// "PDF do diário" screen (#74, D2-pdf-periodo and D2-pdf-pronto). Pro only; the
// file route also refuses Free, even when called directly.

export default async function DiaryPdfScreen({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ dia?: string }>;
}) {
  const { id } = await params;
  const { dia: requestedDay } = await searchParams;
  const day = requestedDay && isValidDate(requestedDay) ? requestedDay : todayInSaoPaulo();
  const session = await requireSession();
  const found = await data().forCompany(session, async (repos) => {
    const project = await repos.projects.find(id);
    if (!project || project.archivedAt) return undefined;
    const plan = await planoDaTela(repos, project.id);
    const count = plan.plano === 'pro' ? await countPdfOptions(repos, project.id, day) : undefined;
    return { project, plan, counts: count };
  });
  if (!found) notFound();
  const { project, plan, counts } = found;

  // Goes back to the day it came from, if it is recorded; otherwise, to the diary.
  const back =
    counts && counts.dia.days > 0 ? `/obras/${project.id}/diario/${day}` : `/obras/${project.id}/diario`;

  const options: ReadyOption[] | undefined =
    counts &&
    (['dia', 'semana', 'mes'] as const).map((choice) => ({
      choice,
      detail: optionDetail(choice, counts[choice].period, counts[choice].days),
      photos: counts[choice].photos,
    }));

  return (
    <main>
      <header className="cabecalho-tela cabecalho-tela--com-acao">
        <Link className="botao-icone" href={back} aria-label={dailyLog.pdf.back}>
          <IconeVoltar />
        </Link>
        <div className="cabecalho-tela__texto">
          <h1>{T.title}</h1>
          <p className="cabecalho-tela__sub">{project.name}</p>
        </div>
      </header>

      {options ? (
        <PdfForm projectId={project.id} day={day} options={options} photosByDay={PHOTOS_PER_DAY_IN_PDF} />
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
            testeUsado={plan.testeUsado}
            podeAssinar={plan.podeAssinar}
          />
          <Link className="botao botao--secundario" href={`/obras/${project.id}/link-do-dono`}>
            {dailyLog.pdf.ownerLink}
          </Link>
        </div>
      )}
    </main>
  );
}
