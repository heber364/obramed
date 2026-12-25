'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { IconeAvanco, IconeCadeado, IconeFechar } from '@/app/icons';
import { ConviteDoPro } from '@/app/plans/pro-invite';
import { SeloPro } from '@/app/plans/pro-badge';
import { NO_STAGE } from '@/domain/rules/expense-by-stage';
import { money as T } from '@/i18n/pt-BR/money';

// Expense Stage field (issue 105, canvas page 14). Below Data,
// above Descrição. Income does not have the field.
//
// On Pro, it sends etapaId: empty is "Sem etapa". On Free it sends nothing, and the
// server keeps the stage the expense already had (editing does not erase the link).

export interface FieldStage {
  id: string;
  name: string;
}

export type StageFieldProps =
  | {
      mode: 'pro';
      /** Active stages, in the Progress order. */
      stages: FieldStage[];
      /** The stage the field shows on open; null is "Sem etapa". */
      initial: string | null;
      /** The initial stage name, also when it was archived (edit only). */
      initialName: string | null;
      /** The initial one came from the last expense: shows "a mesma da última despesa". */
      lastExpenseStage: boolean;
    }
  | { mode: 'sem-etapas'; progress: string }
  | {
      mode: 'gratis';
      /** The expense already has a stage (saved on Pro): stays as it is. */
      savedName: string | null;
      trialUsed: boolean;
      canSubscribe: boolean;
    };

export function StageField(props: StageFieldProps) {
  if (props.mode === 'sem-etapas') {
    return (
      <div className="campo-da-etapa campo-da-etapa--aviso">
        <IconeAvanco />
        <span className="campo-da-etapa__texto">
          <span className="campo-da-etapa__nome">{T.stage.noStagesYet}</span>
          <Link className="campo-da-etapa__link" href={props.progress}>
            {T.stage.buildStages}
          </Link>
        </span>
      </div>
    );
  }
  if (props.mode === 'gratis') return <FreeStage {...props} />;
  return <ProStage {...props} />;
}

function FreeStage({ savedName, trialUsed, canSubscribe }: Extract<StageFieldProps, { mode: 'gratis' }>) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className="campo-da-etapa campo-da-etapa--do-pro"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <IconeCadeado />
        <span className="campo-da-etapa__texto">
          <span className="campo-da-etapa__nome">
            {savedName ? T.stage.label(savedName) : T.stage.linkToStage}
          </span>
          {savedName && <span className="campo-da-etapa__detalhe">{T.stage.keepsAsIs}</span>}
        </span>
        <SeloPro />
      </button>
      {open && (
        <ConviteDoPro
          motivo="despesa-por-etapa"
          testeUsado={trialUsed}
          podeAssinar={canSubscribe}
          onFechar={() => setOpen(false)}
        />
      )}
    </>
  );
}

function ProStage({
  stages,
  initial,
  initialName,
  lastExpenseStage,
}: Extract<StageFieldProps, { mode: 'pro' }>) {
  const [chosen, setChosen] = useState<string | null>(initial);
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const options = useRef<(HTMLButtonElement | null)[]>([]);

  //   // The initial stage may be archived (edit): it shows in the field, but not in the list.
  const archived = initial !== null && !stages.some((e) => e.id === initial);
  const nameOf = (id: string | null) =>
    id === null
      ? NO_STAGE
      : (stages.find((e) => e.id === id)?.name ??
        (id === initial && initialName ? T.stage.archived(initialName) : NO_STAGE));
  const list: (FieldStage | { id: null; name: string })[] = [{ id: null, name: NO_STAGE }, ...stages];
  const marked = list.findIndex((o) => o.id === chosen);

  useEffect(() => {
    const d = dialog.current;
    if (open && d && !d.open) {
      d.showModal();
      options.current[Math.max(marked, 0)]?.focus();
    }
  }, [open, marked]);

  function choose(id: string | null) {
    setChosen(id);
    dialog.current?.close();
  }

  //   // Arrows move between options, as in a radio group.
  function press(e: KeyboardEvent<HTMLDivElement>) {
    const current = options.current.findIndex((b) => b === document.activeElement);
    if (current < 0) return;
    const step =
      e.key === 'ArrowDown' || e.key === 'ArrowRight'
        ? 1
        : e.key === 'ArrowUp' || e.key === 'ArrowLeft'
          ? -1
          : 0;
    if (step === 0) return;
    e.preventDefault();
    options.current[(current + step + list.length) % list.length]?.focus();
  }

  const showLast = lastExpenseStage && chosen === initial && chosen !== null;

  return (
    <>
      <input type="hidden" name="etapaId" value={chosen ?? ''} />
      <button
        type="button"
        className="campo-da-etapa"
        aria-haspopup="dialog"
        aria-label={T.stage.aria(nameOf(chosen))}
        onClick={() => setOpen(true)}
      >
        <IconeAvanco />
        <span className="campo-da-etapa__texto">
          <span className="campo-da-etapa__nome">{T.stage.label(nameOf(chosen))}</span>
          {showLast && <span className="campo-da-etapa__detalhe">{T.stage.sameAsLast}</span>}
        </span>
        <span className="campo-da-etapa__trocar" aria-hidden="true">
          {T.stage.changeLabel}
        </span>
      </button>

      {open && (
        <dialog
          ref={dialog}
          className="folha"
          aria-labelledby="etapa-da-despesa-titulo"
          onClose={() => setOpen(false)}
        >
          <div className="pilha">
            <div className="folha__topo">
              <h2 id="etapa-da-despesa-titulo" className="folha__titulo">
                {T.stage.sheetTitle}
              </h2>
              <button
                type="button"
                className="botao-icone"
                aria-label={T.close}
                onClick={() => dialog.current?.close()}
              >
                <IconeFechar />
              </button>
            </div>
            <div
              className="opcoes-da-etapa"
              role="radiogroup"
              aria-labelledby="etapa-da-despesa-titulo"
              onKeyDown={press}
            >
              {list.map((o, i) => (
                <button
                  key={o.id ?? 'sem-etapa'}
                  ref={(el) => {
                    options.current[i] = el;
                  }}
                  type="button"
                  role="radio"
                  className={`opcao-da-etapa${o.id === null ? ' opcao-da-etapa--sem' : ''}`}
                  aria-checked={o.id === chosen}
                  tabIndex={i === Math.max(marked, 0) ? 0 : -1}
                  onClick={() => choose(o.id)}
                >
                  <span className="opcao-da-etapa__marca" aria-hidden="true" />
                  <span>{o.name}</span>
                </button>
              ))}
            </div>
            <p className="folha__sub">{archived ? T.stage.archivedNoteWithCurrent : T.stage.archivedNote}</p>
          </div>
        </dialog>
      )}
    </>
  );
}
