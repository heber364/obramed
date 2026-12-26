'use client';

import { useState } from 'react';
import { ErrorIcon, CheckIcon } from '@/app/icons';
import type { PeriodChoice } from '@/domain/rules/report';
import { report as T } from '@/i18n/pt-BR/report';
import { PeriodSummary, type SummaryPlan } from './period-summary';
import { pdfText } from './summary-format';

// Period choice and the PDF ready to share or download (issue #12).
// The PDF comes from the ./pdf route; here the browser only receives the file.

export interface PeriodOption {
  amount: PeriodChoice;
  label: string;
  detail?: string;
  /** Piece of the notice: "PDF de dezembro pronto". */
  inNotice: string;
}

type State =
  | { type: 'parado' }
  | { type: 'gerando' }
  | { type: 'erro'; message: string }
  | { type: 'pronto'; file: File; pages: number; inNotice: string };

function fileName(response: Response): string {
  const header = response.headers.get('Content-Disposition') ?? '';
  return /filename="([^"]+)"/.exec(header)?.[1] ?? 'obramed-relatorio.pdf';
}

function download(file: File): void {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function GenerateReport({
  projectId,
  options,
  today,
  plan,
}: {
  projectId: string;
  options: PeriodOption[];
  today: string;
  /** Issue 105: the Por etapa tab and the PDF text depend on the plan. */
  plan: SummaryPlan;
}) {
  const [choice, setChoice] = useState<PeriodChoice>('mes');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState(today);
  const [datesError, setDatesError] = useState<string>();
  const [state, setState] = useState<State>({ type: 'parado' });
  const generating = state.type === 'gerando';
  const inChoiceNotice = options.find((o) => o.amount === choice)?.inNotice ?? T.options.thePeriod;
  //   // The summary only loads with both dates right; until then, it stays hidden.
  const summarySearch =
    choice !== 'datas'
      ? new URLSearchParams({ periodo: choice }).toString()
      : from && to && from <= to
        ? new URLSearchParams({ periodo: choice, de: from, ate: to }).toString()
        : null;

  function choose(amount: PeriodChoice) {
    setChoice(amount);
    setDatesError(undefined);
    setState({ type: 'parado' });
  }

  async function generate() {
    const search = new URLSearchParams({ periodo: choice });
    if (choice === 'datas') {
      if (!from || !to) return setDatesError(T.errors.pickBothDates);
      if (from > to) return setDatesError(T.errors.endBeforeStart);
      search.set('de', from);
      search.set('ate', to);
    }
    setDatesError(undefined);
    setState({ type: 'gerando' });
    try {
      const response = await fetch(`/obras/${projectId}/relatorio/pdf?${search}`, { cache: 'no-store' });
      if (!response.ok || response.headers.get('Content-Type') !== 'application/pdf') {
        return setState({ type: 'erro', message: T.errors.network });
      }
      const file = new File([await response.blob()], fileName(response), { type: 'application/pdf' });
      const pages = Number(response.headers.get('X-Paginas')) || 1;
      const inNotice = options.find((o) => o.amount === choice)?.inNotice ?? T.options.thePeriod;
      setState({ type: 'pronto', file, pages, inNotice });
    } catch {
      setState({ type: 'erro', message: T.errors.network });
    }
  }

  async function share(file: File) {
    const input = { files: [file], title: T.shareTitle };
    if (typeof navigator.canShare === 'function' && navigator.canShare(input)) {
      try {
        await navigator.share(input);
      } catch (e) {
        //         // Closing the share sheet is not an error.
        if (e instanceof DOMException && e.name === 'AbortError') return;
        download(file);
      }
      return;
    }
    download(file);
  }

  return (
    <div className="pilha">
      {state.type === 'erro' && (
        <div className="aviso aviso--erro" role="alert">
          <ErrorIcon />
          <p>{state.message}</p>
        </div>
      )}

      <fieldset className="pilha" disabled={generating}>
        <legend className="campo__rotulo">{T.period}</legend>
        <div className="pilha pilha--estreita" role="group" aria-label={T.periodGroup}>
          {options.map((o) => (
            <button
              key={o.amount}
              type="button"
              className="escolha"
              aria-pressed={choice === o.amount}
              onClick={() => choose(o.amount)}
            >
              {o.label}
              {o.detail && <span className="escolha__detalhe"> ({o.detail})</span>}
            </button>
          ))}
        </div>

        {choice === 'datas' && (
          <div className="datas-do-relatorio">
            <label className="campo">
              <span className="campo__rotulo">{T.from}</span>
              <input
                className="campo__entrada"
                type="date"
                value={from}
                max={today}
                onChange={(e) => setFrom(e.target.value)}
                aria-invalid={datesError !== undefined}
                aria-describedby={datesError ? 'erro-das-datas' : undefined}
              />
            </label>
            <label className="campo">
              <span className="campo__rotulo">{T.to}</span>
              <input
                className="campo__entrada"
                type="date"
                value={to}
                onChange={(e) => setTo(e.target.value)}
                aria-invalid={datesError !== undefined}
                aria-describedby={datesError ? 'erro-das-datas' : undefined}
              />
            </label>
            {datesError && (
              <p id="erro-das-datas" className="campo__erro" role="alert">
                {datesError}
              </p>
            )}
          </div>
        )}
      </fieldset>

      <PeriodSummary
        projectId={projectId}
        search={summarySearch}
        title={T.spendingTitle(inChoiceNotice)}
        plan={plan}
      />

      <p className="campo__ajuda">{pdfText(plan.pro)}</p>

      {state.type === 'pronto' ? (
        <>
          <div className="aviso aviso--sucesso" role="status">
            <CheckIcon />
            <p>{T.pdfReady(state.inNotice, state.pages)}</p>
          </div>
          <button type="button" className="botao" onClick={() => share(state.file)}>
            {T.share}
          </button>
          <button type="button" className="botao botao--secundario" onClick={() => download(state.file)}>
            {T.download}
          </button>
        </>
      ) : (
        <button
          type="button"
          className="botao"
          onClick={generate}
          aria-busy={generating}
          disabled={generating}
        >
          {generating ? T.generating : state.type === 'erro' ? T.retry : T.generate}
        </button>
      )}
    </div>
  );
}
