'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { IconeErro, IconeOk, IconeRelatorio } from '@/app/icons';
import { dailyLog } from '@/i18n/pt-BR/daily-log';
import { monthOf } from '@/lib/dates';
import { photosDetail, fileSummary } from './pdf-helpers';

const T = dailyLog.pdf.screen;

type Choice = 'dia' | 'semana' | 'mes' | 'datas';

export interface ReadyOption {
  choice: 'dia' | 'semana' | 'mes';
  /** "Terça, 15/12 · 1 dia registrado". */
  detail: string;
  /** Photos that go into the PDF for this period. */
  photos: number;
}

const LABELS: Record<ReadyOption['choice'], string> = {
  dia: T.onlyThisDay,
  semana: T.thisWeek,
  mes: T.thisMonth,
};

interface ReadyPdf {
  url: string;
  name: string;
  file: File;
  summary: string;
}

type Phase =
  | { phase: 'escolhendo' }
  | { phase: 'gerando' }
  | { phase: 'pronto'; pdf: ReadyPdf }
  | { phase: 'erro'; message: string };

/** The name the server gave the file, in Content-Disposition. */
export function responseName(header: string | null, reserve: string): string {
  const found = header?.match(/filename="([^"]+)"/);
  return found?.[1] ?? reserve;
}

/** The file route address for what the person chose. */
export function pdfAddress(
  projectId: string,
  request: { choice: Choice; day: string; from: string; to: string; photos: boolean; names: boolean },
): string {
  const search = new URLSearchParams({ periodo: request.choice, dia: request.day });
  if (request.choice === 'datas') {
    search.set('de', request.from);
    search.set('ate', request.to);
  }
  search.set('fotos', request.photos ? '1' : '0');
  search.set('nomes', request.names ? '1' : '0');
  return `/obras/${projectId}/diario/pdf/arquivo?${search.toString()}`;
}

/** Only the OBRAMED server writes these texts (400, 403, 404); anything else becomes the default message. */
async function errorMessage(response: Response): Promise<string> {
  if (![400, 403, 404].includes(response.status)) return T.failed;
  const type = response.headers.get('Content-Type') ?? '';
  if (!type.startsWith('text/plain')) return T.failed;
  const text = (await response.text()).trim();
  return text.length > 0 && text.length <= 200 ? text : T.failed;
}

export function PdfForm({
  projectId,
  day,
  options,
  photosByDay,
}: {
  projectId: string;
  day: string;
  options: readonly ReadyOption[];
  photosByDay: number;
}) {
  const [choice, setChoice] = useState<Choice>('mes');
  const [from, setFrom] = useState(`${monthOf(day)}-01`);
  const [to, setTo] = useState(day);
  const [photos, setPhotos] = useState(true);
  const [names, setNames] = useState(false);
  const [state, setState] = useState<Phase>({ phase: 'escolhendo' });
  const [canSend, setCanSend] = useState(false);

  const readyUrl = state.phase === 'pronto' ? state.pdf.url : null;
  // The file stays in the browser's memory: it goes away when the person leaves or generates another.
  useEffect(() => {
    return () => {
      if (readyUrl) URL.revokeObjectURL(readyUrl);
    };
  }, [readyUrl]);

  const choicePhotos = choice === 'datas' ? null : (options.find((o) => o.choice === choice)?.photos ?? 0);
  const generating = state.phase === 'gerando';

  async function generate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setState({ phase: 'gerando' });
    try {
      const response = await fetch(pdfAddress(projectId, { choice, day, from, to, photos, names }), {
        credentials: 'same-origin',
        cache: 'no-store',
      });
      if (!response.ok) {
        setState({ phase: 'erro', message: await errorMessage(response) });
        return;
      }
      const blob = await response.blob();
      const name = responseName(response.headers.get('Content-Disposition'), 'diario.pdf');
      const file = new File([blob], name, { type: 'application/pdf' });
      const summary = fileSummary(
        Number(response.headers.get('X-Dias') ?? 0),
        Number(response.headers.get('X-Fotos') ?? 0),
        blob.size,
      );
      setCanSend(typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] }));
      setState({ phase: 'pronto', pdf: { url: URL.createObjectURL(blob), name, file, summary } });
    } catch {
      setState({ phase: 'erro', message: T.failed });
    }
  }

  async function send(pdf: ReadyPdf) {
    try {
      await navigator.share({ files: [pdf.file], title: pdf.name });
    } catch {
      // The person closed the phone sheet: nothing to do.
    }
  }

  if (state.phase === 'pronto') {
    const { pdf } = state;
    return (
      <div className="pilha">
        <div className="aviso aviso--sucesso" role="status">
          <IconeOk />
          <div>
            <p>
              <strong>{T.ready}</strong>
            </p>
            <p>{T.readySub}</p>
          </div>
        </div>
        <div className="arquivo-pronto">
          <span className="opcao-de-compartilhar__icone">
            <IconeRelatorio />
          </span>
          <span className="arquivo-pronto__texto">
            <span className="arquivo-pronto__nome">{pdf.name}</span>
            <span className="campo__ajuda">{pdf.summary}</span>
          </span>
        </div>
        {canSend && (
          <button type="button" className="botao" onClick={() => void send(pdf)}>
            {T.sendOnWhatsapp}
          </button>
        )}
        <a className={canSend ? 'botao botao--secundario' : 'botao'} href={pdf.url} download={pdf.name}>
          {T.download}
        </a>
        <button
          type="button"
          className="botao botao--secundario"
          onClick={() => setState({ phase: 'escolhendo' })}
        >
          {T.another}
        </button>
      </div>
    );
  }

  return (
    <form className="pilha" onSubmit={generate} aria-busy={generating || undefined}>
      <fieldset className="pilha grupo-escolhas" disabled={generating}>
        <legend>{T.period}</legend>
        {options.map((o) => (
          <label key={o.choice} className="escolha-radio">
            <input
              type="radio"
              name="periodo"
              value={o.choice}
              checked={choice === o.choice}
              onChange={() => setChoice(o.choice)}
            />
            <span className="escolha-radio__texto">
              {LABELS[o.choice]}
              <span className="escolha-radio__detalhe">{o.detail}</span>
            </span>
          </label>
        ))}
        <label className="escolha-radio">
          <input
            type="radio"
            name="periodo"
            value="datas"
            checked={choice === 'datas'}
            onChange={() => setChoice('datas')}
          />
          <span className="escolha-radio__texto">
            {T.pickDates}
            <span className="escolha-radio__detalhe">{T.fromDayToDay}</span>
          </span>
        </label>
        {choice === 'datas' && (
          <div className="datas-do-pdf">
            <div className="campo">
              <label className="campo__rotulo" htmlFor="pdf-de">
                {T.from}
              </label>
              <input
                id="pdf-de"
                className="campo__entrada"
                type="date"
                required
                value={from}
                max={to || undefined}
                onChange={(e) => setFrom(e.currentTarget.value)}
              />
            </div>
            <div className="campo">
              <label className="campo__rotulo" htmlFor="pdf-ate">
                {T.to}
              </label>
              <input
                id="pdf-ate"
                className="campo__entrada"
                type="date"
                required
                value={to}
                min={from || undefined}
                onChange={(e) => setTo(e.currentTarget.value)}
              />
            </div>
          </div>
        )}
      </fieldset>

      <fieldset className="pilha grupo-escolhas" disabled={generating}>
        <legend>{T.whatsIncluded}</legend>
        <label className="escolha-radio">
          <input
            type="checkbox"
            name="fotos"
            checked={photos}
            onChange={(e) => setPhotos(e.currentTarget.checked)}
          />
          <span className="escolha-radio__texto">
            {T.photos}
            <span className="escolha-radio__detalhe">{photosDetail(photosByDay, choicePhotos)}</span>
          </span>
        </label>
        <label className="escolha-radio">
          <input
            type="checkbox"
            name="nomes"
            checked={names}
            onChange={(e) => setNames(e.currentTarget.checked)}
          />
          <span className="escolha-radio__texto">
            {T.crewNames}
            <span className="escolha-radio__detalhe">{T.noNamesExample}</span>
          </span>
        </label>
      </fieldset>

      {state.phase === 'erro' && (
        <div className="aviso aviso--erro" role="alert">
          <IconeErro />
          <p>{state.message}</p>
        </div>
      )}

      <button type="submit" className="botao" disabled={generating} aria-busy={generating || undefined}>
        {generating ? T.generating : T.generate}
      </button>
      {generating && (
        <p className="campo__ajuda" role="status">
          {T.takesAWhile}
        </p>
      )}
    </form>
  );
}
