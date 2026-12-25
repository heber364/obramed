import Link from 'next/link';
import { FaixaSoConsulta, obraEstaSoConsulta } from '@/app/plans/read-only';
import { IconeAvancar, IconeOk, IconeRelatorio, IconeVoltar } from '@/app/icons';
import type { Entry } from '@/domain/entities';
import { categoryLabel } from '@/domain/rules/entries';
import {
  shiftMonth,
  isValidMonth,
  todayInSaoPaulo,
  monthOf,
  monthName,
  lowercaseMonthName,
  dayGroupLabel,
} from '@/lib/dates';
import { formatReais } from '@/lib/money';
import { PostedNotice } from './entry-saved-notice';
import { loadMoney, readFilter, filterText, type Filter } from './load';
import { money as T } from '@/i18n/pt-BR/money';
import { CHIPS } from './chips';
import { postedText, signedAmount } from './entry-format';

// Month list (Financeiro), specified in issue #12. The chips and the month arrows
// are links (they change the URL), so the chosen chip uses aria-current, not
// aria-pressed, which only applies to a button.

function filterLabel(f: Filter): string {
  return CHIPS.find((c) => filterText(c.filter) === filterText(f))?.label ?? '';
}

function groupByDay(entries: Entry[]): [string, Entry[]][] {
  const groups = new Map<string, Entry[]>();
  for (const l of entries) groups.set(l.date, [...(groups.get(l.date) ?? []), l]);
  return [...groups.entries()];
}

export default async function Finance({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    mes?: string;
    categoria?: string;
    lancado?: string;
    excluido?: string;
    desfeito?: string;
  }>;
}) {
  const { id } = await params;
  const search = await searchParams;
  const today = todayInSaoPaulo();
  const currentMonth = monthOf(today);
  const month =
    search.mes && isValidMonth(search.mes) && search.mes <= currentMonth ? search.mes : currentMonth;
  const filter = readFilter(search.categoria);
  const screen = await loadMoney(id, month, filter, search.lancado);
  const readOnly = await obraEstaSoConsulta(id);
  const { project, summary, entries } = screen;

  const base = `/obras/${project.id}/financeiro`;
  const url = (m: string, f?: Filter) => {
    const p = new URLSearchParams({ mes: m });
    if (f) p.set('categoria', filterText(f));
    return `${base}?${p}`;
  };
  const balanceNegative = summary.balanceCents < 0;
  const monthLabel = lowercaseMonthName(month);

  return (
    <main>
      <header className="cabecalho-tela cabecalho-tela--com-acao">
        <div className="cabecalho-tela__texto">
          <h1>{T.list.title}</h1>
          <p className="cabecalho-tela__sub cabecalho-tela__titulo-curto">{project.name}</p>
        </div>
        <Link className="botao-icone" href={`/obras/${project.id}/relatorio`} aria-label={T.list.reportAria}>
          <IconeRelatorio />
        </Link>
      </header>
      {readOnly && <FaixaSoConsulta />}

      <div className="pilha">
        {screen.posted && (
          <PostedNotice
            id={screen.posted.id}
            text={postedText(screen.posted)}
            urlNoNotice={url(month, filter)}
          />
        )}
        {(search.excluido === '1' || search.desfeito === '1') && (
          <div className="aviso aviso--sucesso" role="status">
            <IconeOk />
            <p>{search.desfeito === '1' ? T.list.undone : T.list.deleted}</p>
          </div>
        )}

        <nav className="seletor-mes" aria-label={T.list.month}>
          <Link
            className="seletor-mes__seta"
            href={url(shiftMonth(month, -1), filter)}
            aria-label={T.list.previousMonth}
          >
            <IconeVoltar />
          </Link>
          <p className="seletor-mes__nome" aria-live="polite">
            {monthName(month)}
          </p>
          {month < currentMonth ? (
            <Link
              className="seletor-mes__seta"
              href={url(shiftMonth(month, 1), filter)}
              aria-label={T.list.nextMonth}
            >
              <IconeAvancar />
            </Link>
          ) : (
            <span
              className="seletor-mes__seta"
              role="link"
              aria-disabled="true"
              aria-label={T.list.nextMonth}
            >
              <IconeAvancar />
            </span>
          )}
        </nav>

        <section className="totais-mes" aria-label={T.list.monthTotals}>
          <div className="totais-mes__item">
            <p className="card__rotulo">{T.list.entered}</p>
            <p className="totais-mes__numero lancamento__valor--entrada">
              {T.signedAmount(true, formatReais(summary.incomeCents))}
            </p>
          </div>
          <div className="totais-mes__item">
            <p className="card__rotulo">{T.list.left}</p>
            <p className="totais-mes__numero">{T.signedAmount(false, formatReais(summary.expenseCents))}</p>
          </div>
          <div className="totais-mes__item totais-mes__item--saldo">
            <p className="card__rotulo">{T.list.balance}</p>
            <p
              className="totais-mes__numero"
              aria-label={T.list.balanceAria(balanceNegative, formatReais(summary.balanceCents))}
            >
              {T.list.balanceText(balanceNegative, formatReais(summary.balanceCents))}
            </p>
          </div>
        </section>

        <div className="chips" role="group" aria-label={T.list.filterByCategory}>
          <Link className="chips__chip" href={url(month)} aria-current={!filter ? 'true' : undefined}>
            {!filter && <IconeOk />}
            {T.list.all}
          </Link>
          {CHIPS.map((c) => {
            const active = filter !== undefined && filterText(filter) === filterText(c.filter);
            return (
              <Link
                key={filterText(c.filter)}
                className="chips__chip"
                href={url(month, c.filter)}
                aria-current={active ? 'true' : undefined}
              >
                {active && <IconeOk />}
                {c.label}
              </Link>
            );
          })}
        </div>

        {filter && entries.length > 0 && (
          <p className="resumo-filtro">
            {T.list.filterSummary(
              filterLabel(filter),
              monthLabel,
              formatReais(screen.filterTotalCents),
              entries.length,
            )}
          </p>
        )}

        {entries.length === 0 ? (
          filter ? (
            <div className="vazio">
              <p className="vazio__titulo">{T.list.nothingIn(filterLabel(filter))}</p>
              <Link className="botao botao--secundario" href={url(month)}>
                {T.list.seeAll}
              </Link>
            </div>
          ) : (
            <div className="vazio">
              <p className="vazio__titulo">{T.list.nothingLogged(monthLabel)}</p>
              <p>{T.list.emptyHint}</p>
            </div>
          )
        ) : (
          groupByDay(entries).map(([day, forDay]) => (
            <section key={day} className="grupo-dia" aria-labelledby={`dia-${day}`}>
              <h2 id={`dia-${day}`} className="grupo-dia__titulo">
                {dayGroupLabel(day, today)}
              </h2>
              <ul className="lista lista--colada">
                {forDay.map((l) => (
                  <li key={l.id}>
                    <Link
                      className="lancamento lancamento--link"
                      href={`/obras/${project.id}/financeiro/${l.id}`}
                    >
                      <div className="lancamento__texto">
                        <p className="lancamento__titulo">{categoryLabel(l.type, l.category)}</p>
                        <p className="lancamento__sub">
                          {[l.description, l.createdByName].filter(Boolean).join(' · ')}
                        </p>
                      </div>
                      <p
                        className={`lancamento__valor lancamento__valor--${l.type === 'receita' ? 'entrada' : 'saida'}`}
                      >
                        {signedAmount(l)}
                      </p>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))
        )}
      </div>
    </main>
  );
}
