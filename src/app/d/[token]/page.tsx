import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { IconeEquipe } from '@/app/icons';
import { IconeDoClima } from '@/app/(app)/obras/[id]/diario/weather-icon';
import type { OwnerLinkDay } from '@/domain/entities';
import { jobTitlesText } from '@/domain/rules/day-roles';
import { weatherLabel, crewText } from '@/domain/rules/diary';
import { ownerPage as T } from '@/i18n/pt-BR/owner-link';
import { todayInSaoPaulo } from '@/lib/dates';
import { formatReais } from '@/lib/money';
import { diaAntesValido, obraDoToken } from './read';
import { fotosDoCard, linhaDaEmpresa, rotuloDoDiaPublico, textoDaAtualizacao, textoDaFoto } from './format';

// Página que o dono abre pelo WhatsApp (#15). Renderizada no servidor e sem
// JavaScript próprio: funciona em celular velho e internet ruim. Os
// cabeçalhos (no-referrer, noindex, no-store) vêm do next.config, e o limite
// por IP do src/proxy.ts.

export const dynamic = 'force-dynamic';

interface Props {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ antes?: string | string[] }>;
}

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { token } = await params;
  const obra = await obraDoToken(token, diaAntesValido((await searchParams).antes));
  if (!obra) return { title: T.brand };
  return {
    title: T.metaTitle(obra.project),
    openGraph: {
      title: T.metaOgTitle(obra.project),
      description: T.metaOgDescription,
    },
  };
}

export default async function PaginaDoDono({ params, searchParams }: Props) {
  const { token } = await params;
  const antes = diaAntesValido((await searchParams).antes);
  const obra = await obraDoToken(token, antes);
  if (!obra) notFound();
  const hoje = todayInSaoPaulo();
  const base = `/d/${token}`;
  const ultimo = obra.days.at(-1)?.date;

  return (
    <main className="pagina-publica__conteudo">
      <section className="pagina-publica__abertura">
        <p className="card__rotulo">{T.heading}</p>
        <h1 className="pagina-publica__nome">{obra.project}</h1>
        <p>{linhaDaEmpresa(obra.company, obra.startDate)}</p>
        {obra.updatedAt && <p className="pagina-publica__atualizado">{textoDaAtualizacao(obra.updatedAt)}</p>}
      </section>

      <div className="pilha">
        {obra.percent !== null && (
          <section className="card" aria-labelledby="pronta-rotulo">
            <p className="card__rotulo" id="pronta-rotulo">
              {T.ready}
            </p>
            <p className="pagina-publica__percentual">{obra.percent}%</p>
            <span
              className="progresso progresso--grande"
              role="progressbar"
              aria-labelledby="pronta-rotulo"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={obra.percent}
            >
              <span className="progresso__barra" style={{ width: `${obra.percent}%` }} />
            </span>
          </section>
        )}

        <section className="card card--destaque" aria-labelledby="gasto-rotulo">
          <p className="card__rotulo" id="gasto-rotulo">
            {T.spent}
          </p>
          <p className="card__numero">
            <span className="card__cifrao">{T.currency}</span>
            {formatReais(obra.totalSpentCents)}
          </p>
        </section>

        <section className="pilha" aria-labelledby="diario-titulo">
          <h2 id="diario-titulo">{T.diary}</h2>
          {obra.days.length === 0 && !antes ? (
            <div className="vazio">
              <p className="vazio__titulo">{T.diaryEmptyTitle}</p>
              <p>{T.diaryEmpty}</p>
            </div>
          ) : (
            <ol className="pilha lista-limpa">
              {obra.days.map((dia) => (
                <li key={dia.date}>
                  <DiaPublico dia={dia} hoje={hoje} base={base} />
                </li>
              ))}
            </ol>
          )}
          {obra.hasMoreDays && ultimo && (
            <a className="botao botao--secundario" href={`${base}?antes=${ultimo}`}>
              {T.olderDays}
            </a>
          )}
          {antes && (
            <a className="card__link" href={base}>
              {T.newerDays}
            </a>
          )}
        </section>
      </div>
    </main>
  );
}

function DiaPublico({ dia, hoje, base }: { dia: OwnerLinkDay; hoje: string; base: string }) {
  const { mostrar, resto } = fotosDoCard(dia.photos.length);
  const titulo = `dia-${dia.date}`;
  return (
    <article className="card dia-publico" aria-labelledby={titulo}>
      <h3 className="card__rotulo" id={titulo}>
        {rotuloDoDiaPublico(dia.date, hoje)}
      </h3>
      <p className="dia-publico__linha">
        <span>
          <IconeDoClima clima={dia.weather} />
          {weatherLabel(dia.weather)}
        </span>
        <span>
          <IconeEquipe />
          {dia.crewSize === 0 ? T.nobody : T.peopleOnSite(crewText(dia.crewSize))}
        </span>
      </p>
      {dia.jobTitles.length > 0 && (
        <p className="dia-publico__funcoes">{jobTitlesText(dia.jobTitles, dia.crewSize)}</p>
      )}
      <p className="dia-publico__servicos">{dia.services}</p>
      {dia.photos.length > 0 && (
        <ul className="dia-publico__fotos lista-limpa">
          {dia.photos.slice(0, mostrar).map((id, i) => (
            <li key={id}>
              <a href={`${base}/foto/${id}`}>
                {/* eslint-disable-next-line @next/next/no-img-element -- miniatura servida pela rota do link, sem otimizador */}
                <img
                  src={`${base}/foto/${id}/miniatura`}
                  alt={textoDaFoto(dia.date, i + 1, dia.photos.length)}
                  loading="lazy"
                  decoding="async"
                />
              </a>
            </li>
          ))}
          {resto > 0 && dia.photos[mostrar] && (
            <li>
              <a className="dia-publico__mais" href={`${base}/foto/${dia.photos[mostrar]}`}>
                +{resto}
                <span className="so-leitor"> {T.morePhotos}</span>
              </a>
            </li>
          )}
        </ul>
      )}
    </article>
  );
}
