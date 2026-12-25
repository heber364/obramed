'use client';

import { useRouter } from 'next/navigation';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent,
  type ReactNode,
} from 'react';
import { CloseIcon } from '@/app/icons';
import { money } from '@/i18n/pt-BR/money';
import { onAskClose, onBack, shouldSave, inputsToLeave } from './sheet-history';
import { CONTINUE_POSTING, DISCARD, DISCARD_TITLE } from './sheet-format';

// Post sheet (issue 117, canvas page 16): the same category and amount flow,
// in a sheet that rises from the bottom of the current screen. It is an
// intercepted route (@folha/(.)lancar): opening the sheet pushes an entry onto the
// history, so Android's back and the back gesture close the sheet and
// leave the screen as it was. Opened directly (saved link, reload), the same
// route shows the own page.
//
// Closes with the ✕, with Esc, tapping the backdrop, dragging down or with
// back. If the person changed something, it asks before discarding: for back
// to ask too, the sheet keeps one extra history entry while there is a change.

interface Change {
  dirty: boolean;
  notice: string;
}

interface Sheet {
  /** The form says whether the person changed something and the discard notice text. */
  reportChange: (change: Change) => void;
  /** Before saving: removes the saved entry from the history, so saving swaps the sheet for the saved screen. */
  beforeSave: () => Promise<void>;
  /** After an attempt that did not leave the sheet (validation error, failure). */
  afterSave: () => void;
  /** Go to another step of the sheet (the category "trocar") without leaving an extra history entry. */
  switchStep: (destination: string) => void;
}

const SheetContext = createContext<Sheet | null>(null);

/** Inside the Post sheet, what it offers; on the own page, null. */
export function usePostSheet(): Sheet | null {
  return useContext(SheetContext);
}

/** How far to drag down (px) for the sheet to close. */
const DRAG_TO_CLOSE = 96;

export function PostSheet({
  title,
  sub,
  high = false,
  children,
}: {
  title: string;
  sub: string;
  /** Amount step: the sheet rises almost to the top, so the 56 px keyboard fits. */
  high?: boolean;
  children?: ReactNode;
}) {
  const router = useRouter();
  const sheet = useRef<HTMLDialogElement>(null);
  const discard = useRef<HTMLDialogElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const [change, setChange] = useState<Change>({ dirty: false, notice: '' });
  const [asking, setAsking] = useState(false);
  const [drag, setDrag] = useState(0);
  const [attempts, setAttempts] = useState(0);
  const dragStart = useRef<number | null>(null);
  // History state, outside React so it is not lost between renders.
  const saved = useRef(false);
  const leaving = useRef(false);
  const saving = useRef(false);

  const leave = useCallback(() => {
    if (leaving.current) return;
    leaving.current = true;
    const inputs = inputsToLeave({ saved: saved.current });
    saved.current = false;
    if (inputs === 2) window.history.go(-2);
    else router.back();
  }, [router]);

  const askClose = useCallback(() => {
    if (onAskClose(change.dirty) === 'perguntar') setAsking(true);
    else leave();
  }, [change.dirty, leave]);

  // Opens as a modal before painting (changing step does not flicker the screen
  // below): focus is trapped in the sheet and goes to the title. On leaving, it goes back to
  // the button that opened it (the bar's Lançar, the detail's Editar); from one step
  // to the other, focus passes through it and the new sheet keeps it again.
  useLayoutEffect(() => {
    const whoOpened = document.activeElement as HTMLElement | null;
    const dialog = sheet.current;
    if (dialog && !dialog.open) dialog.showModal();
    titleRef.current?.focus();
    return () => {
      if (whoOpened?.isConnected) whoOpened.focus();
    };
  }, []);

  // With a change, keeps one extra entry: back removes that entry (the screen
  // does not change) and the sheet asks, instead of closing.
  useEffect(() => {
    const state = { saved: saved.current, leaving: leaving.current, saving: saving.current };
    if (shouldSave({ ...state, dirty: change.dirty, asking })) {
      window.history.pushState(window.history.state, '', window.location.href);
      saved.current = true;
    }
  }, [change.dirty, asking, attempts]);

  useEffect(() => {
    function returned() {
      const state = { saved: saved.current, leaving: leaving.current, saving: saving.current };
      if (onBack(state) === 'ignorar') return;
      saved.current = false;
      setAsking(true);
    }
    window.addEventListener('popstate', returned);
    return () => window.removeEventListener('popstate', returned);
  }, []);

  useEffect(() => {
    const d = discard.current;
    if (!d) return;
    if (asking && !d.open) d.showModal();
    if (!asking && d.open) d.close();
  }, [asking]);

  const removeSavedEntry = useCallback(async () => {
    if (!saved.current) return;
    saved.current = false;
    await new Promise<void>((ready) => {
      window.addEventListener('popstate', () => ready(), { once: true });
      window.history.back();
    });
  }, []);

  const context: Sheet = {
    reportChange: useCallback(
      (isNew: Change) =>
        setChange((current) =>
          current.dirty === isNew.dirty && current.notice === isNew.notice ? current : isNew,
        ),
      [],
    ),
    beforeSave: useCallback(async () => {
      saving.current = true;
      await removeSavedEntry();
    }, [removeSavedEntry]),
    afterSave: useCallback(() => {
      saving.current = false;
      // Stays in the sheet with a change: keeps the entry again.
      setAttempts((n) => n + 1);
    }, []),
    switchStep: useCallback(
      (destination: string) => {
        leaving.current = true;
        void removeSavedEntry().then(() => router.replace(destination, { scroll: false }));
      },
      [router, removeSavedEntry],
    ),
  };

  function drop() {
    const distance = drag;
    dragStart.current = null;
    setDrag(0);
    if (distance > DRAG_TO_CLOSE) askClose();
  }

  return (
    <SheetContext.Provider value={context}>
      <dialog
        ref={sheet}
        className={`folha folha--lancar${high ? ' folha--alta' : ''}`}
        aria-labelledby="folha-do-lancar-titulo"
        style={drag ? { transform: `translateY(${drag}px)` } : undefined}
        onCancel={(e) => {
          // Esc, ou o voltar do Android fechando o diálogo: pergunta antes.
          e.preventDefault();
          askClose();
        }}
        onClose={() => {
          // O navegador fechou sem deixar perguntar: abre de novo e pergunta.
          const dialog = sheet.current;
          if (leaving.current || saving.current || !dialog?.isConnected) return;
          dialog.showModal();
          askClose();
        }}
        onClick={(e) => {
          // Toque no fundo escurecido (fora da folha) fecha.
          if (e.target !== sheet.current) return;
          const r = sheet.current.getBoundingClientRect();
          const inside =
            e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
          if (!inside) askClose();
        }}
      >
        <div
          className="folha__pegador"
          aria-hidden="true"
          onPointerDown={(e: PointerEvent<HTMLDivElement>) => {
            dragStart.current = e.clientY;
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e: PointerEvent<HTMLDivElement>) => {
            if (dragStart.current === null) return;
            setDrag(Math.max(0, e.clientY - dragStart.current));
          }}
          onPointerUp={drop}
          onPointerCancel={drop}
        >
          <span />
        </div>
        <div className="folha__topo">
          <div>
            <h2 id="folha-do-lancar-titulo" className="folha__titulo" ref={titleRef} tabIndex={-1}>
              {title}
            </h2>
            <p className="folha__sub">{sub}</p>
          </div>
          <button type="button" className="botao-icone" aria-label={money.close} onClick={askClose}>
            <CloseIcon />
          </button>
        </div>
        {children}
      </dialog>

      {/* Sibling of the sheet, not a child: it must not inherit the sheet's fixed height,
          flex layout and drag transform (bug 222, WebKit stretched it to the whole screen). */}
      <dialog
        ref={discard}
        className="aviso-de-descarte"
        role="alertdialog"
        aria-labelledby="descarte-titulo"
        aria-describedby="descarte-texto"
        onCancel={(e) => {
          e.preventDefault();
          setAsking(false);
        }}
      >
        <h2 id="descarte-titulo" className="aviso-de-descarte__titulo">
          {DISCARD_TITLE}
        </h2>
        <p id="descarte-texto">{change.notice}</p>
        <button type="button" className="botao" autoFocus onClick={() => setAsking(false)}>
          {CONTINUE_POSTING}
        </button>
        <button
          type="button"
          className="botao botao--perigo"
          onClick={() => {
            setAsking(false);
            leave();
          }}
        >
          {DISCARD}
        </button>
      </dialog>
    </SheetContext.Provider>
  );
}
