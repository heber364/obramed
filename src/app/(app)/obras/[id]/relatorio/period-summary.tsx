'use client';

import { useEffect, useState } from 'react';
import { ErrorIcon } from '@/app/icons';
import { ProInvitation } from '@/app/plans/pro-invite';
import { ProBadge } from '@/app/plans/pro-badge';
import type { ExpensesSummary } from '@/domain/rules/report';
import { report as T } from '@/i18n/pt-BR/report';
import { formatReais } from '@/lib/money';
import { summaryEntries, stageRowName, summaryPercent } from './summary-format';

// "Despesas de [mês]" card with the Por categoria and Por etapa tabs (issue 105,
// E-relatorio-cat, E-relatorio-etapa, E-relatorio-gratis and E-estados). Reads from the
// ./resumo route on each period change. The Por etapa tab is Pro: on Free
// it has the PRO badge and opens the invitation, and the server does not even send the sum.

export interface SummaryPlan {
  pro: boolean;
  trialUsed: boolean;
  canSubscribe: boolean;
}

type Result = { type: 'erro' } | { type: 'pronto'; summary: ExpensesSummary };
type State = { type: 'carregando' } | Result;

interface Row {
  key: string;
  name: string;
  quantity: number;
  totalCents: number;
  percentTenths: number;
  noStage?: boolean;
}

export function PeriodSummary({
  projectId,
  search,
  title,
  plan,
}: {
  projectId: string;
  /** The period query ("periodo=mes"), or null while the dates are not complete. */
  search: string | null;
  /** "Despesas de dezembro". */
  title: string;
  plan: SummaryPlan;
}) {
  //   // The result keeps which request it came from: another period (or "Tentar de novo")
  //   // goes back to "loading" until the new answer arrives.
  const [read, setRead] = useState<{ request: string; result: Result }>();
  const [tab, setTab] = useState<'categoria' | 'etapa'>('categoria');
  const [invite, setInvite] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const request = search === null ? null : `${search}#${attempt}`;

  useEffect(() => {
    if (search === null || request === null) return;
    const stop = new AbortController();
    fetch(`/obras/${projectId}/relatorio/resumo?${search}`, { cache: 'no-store', signal: stop.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error('resumo');
        const summary = (await response.json()) as ExpensesSummary;
        setRead({ request, result: { type: 'pronto', summary } });
      })
      .catch(() => {
        if (!stop.signal.aborted) setRead({ request, result: { type: 'erro' } });
      });
    return () => stop.abort();
  }, [projectId, search, request]);

  const state: State = read && read.request === request ? read.result : { type: 'carregando' };

  if (search === null) return null;

  const summary = state.type === 'pronto' ? state.summary : undefined;
  const showStage = tab === 'etapa' && plan.pro;
  const rows: Row[] = !summary
    ? []
    : showStage
      ? (summary.byStage ?? []).map((l) => ({
          key: l.stageId ?? 'sem-etapa',
          name: stageRowName(l),
          quantity: l.count,
          totalCents: l.totalCents,
          percentTenths: l.tenthsOfPercent,
          noStage: l.stageId === null,
        }))
      : summary.byCategory.map((l) => ({
          key: l.value,
          name: l.label,
          quantity: l.count,
          totalCents: l.totalCents,
          percentTenths: l.tenthsOfPercent,
        }));

  function touchTab(which: 'categoria' | 'etapa') {
    if (which === 'etapa' && !plan.pro) return setInvite(true);
    setTab(which);
  }

  return (
    <section
      className="card resumo-do-periodo"
      aria-label={T.summary.label}
      aria-busy={state.type === 'carregando'}
    >
      <div className="resumo-do-periodo__topo">
        <h2 className="resumo-do-periodo__titulo">{title}</h2>
        {summary && (
          <b className="resumo-do-periodo__total">{T.summary.amount(formatReais(summary.totalCents))}</b>
        )}
      </div>

      <div className="abas" role="tablist" aria-label={T.summary.tabsLabel}>
        <button
          type="button"
          role="tab"
          id="aba-por-categoria"
          className="abas__aba"
          aria-selected={!showStage}
          aria-controls="painel-do-resumo"
          onClick={() => touchTab('categoria')}
        >
          {T.summary.byCategory}
        </button>
        <button
          type="button"
          role="tab"
          id="aba-por-etapa"
          className="abas__aba"
          aria-selected={showStage}
          aria-controls={plan.pro ? 'painel-do-resumo' : undefined}
          aria-haspopup={plan.pro ? undefined : 'dialog'}
          onClick={() => touchTab('etapa')}
        >
          {T.summary.byStage}
          {!plan.pro && <ProBadge />}
        </button>
      </div>

      <div
        id="painel-do-resumo"
        role="tabpanel"
        aria-labelledby={showStage ? 'aba-por-etapa' : 'aba-por-categoria'}
      >
        {state.type === 'carregando' && (
          <ul className="resumo-do-periodo__lista" aria-hidden="true">
            {[0, 1, 2].map((i) => (
              <li key={i} className="esqueleto resumo-do-periodo__esqueleto" />
            ))}
          </ul>
        )}
        {state.type === 'erro' && (
          <div className="pilha pilha--estreita" role="alert">
            <div className="aviso aviso--erro">
              <ErrorIcon />
              <p>
                {T.summary.loadError}
                <br />
                {T.summary.loadErrorHint}
              </p>
            </div>
            <button
              type="button"
              className="botao botao--secundario"
              onClick={() => setAttempt((t) => t + 1)}
            >
              {T.summary.retry}
            </button>
          </div>
        )}
        {summary && summary.count === 0 && <p className="resumo-do-periodo__vazio">{T.summary.empty}</p>}
        {summary && summary.count > 0 && (
          <ul className="resumo-do-periodo__lista">
            {rows.map((l) => (
              <li
                key={l.key}
                className={`linha-do-resumo${l.noStage ? ' linha-do-resumo--sem-etapa' : ''}${
                  l.quantity === 0 ? ' linha-do-resumo--zerada' : ''
                }`}
              >
                <div className="linha-do-resumo__texto">
                  <span>
                    <b>{l.name}</b>{' '}
                    <span className="linha-do-resumo__detalhe">· {summaryEntries(l.quantity)}</span>
                  </span>
                  <span className="linha-do-resumo__valor">
                    {T.summary.amount(formatReais(l.totalCents))}{' '}
                    <span className="linha-do-resumo__detalhe">{summaryPercent(l.percentTenths)}</span>
                  </span>
                </div>
                <div className="linha-do-resumo__barra" aria-hidden="true">
                  <div className="linha-do-resumo__parte" style={{ width: `${l.percentTenths / 10}%` }} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {invite && (
        <ProInvitation
          reason="despesa-por-etapa"
          trialUsed={plan.trialUsed}
          canSubscribe={plan.canSubscribe}
          onClose={() => setInvite(false)}
        />
      )}
    </section>
  );
}
