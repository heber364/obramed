'use client';

import { unstable_rethrow } from 'next/navigation';
import { useActionState, useRef } from 'react';
import { ErrorIcon } from '@/app/icons';
import type { EntryType } from '@/domain/entities';
import { money as T } from '@/i18n/pt-BR/money';
import { deleteEntry, type EntryState } from '../actions';

interface State extends EntryState {
  failure?: boolean;
}

export function DeleteEntry({
  id,
  type,
  summary,
}: {
  id: string;
  type: EntryType;
  /** "R$ 1.480,00 · Material · 10/12/2026 · Cimento" */
  summary: string;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const name = type === 'receita' ? T.kind.income.lower : T.kind.expense.lower;

  const [state, send, deleting] = useActionState(async (previous: State, form: FormData): Promise<State> => {
    try {
      const response = await deleteEntry({}, form);
      return { ...response, failure: !response.error };
    } catch (error) {
      // The redirect after deleting arrives as a Next exception: let it through.
      unstable_rethrow(error);
      return { failure: true };
    }
  }, {});

  function open() {
    dialogRef.current?.showModal();
    // Focus starts on Cancel; Esc closes (<dialog> behavior).
    cancelRef.current?.focus();
  }

  const message = state.error ?? (state.failure ? T.detail.deleteFailed : undefined);

  return (
    <>
      <button type="button" className="botao botao--perigo" onClick={open}>
        {T.detail.deleteTitle(name)}
      </button>

      <dialog ref={dialogRef} className="dialogo" aria-labelledby="dialogo-excluir-titulo">
        <form action={send} className="pilha">
          <input type="hidden" name="id" value={id} />
          <h2 id="dialogo-excluir-titulo">{T.detail.deleteDialogTitle(name)}</h2>
          <p>
            <strong>{summary}</strong>
          </p>
          <p>{T.detail.deleteHint}</p>
          {message && (
            <div className="aviso aviso--erro" role="alert">
              <ErrorIcon />
              <p>{message}</p>
            </div>
          )}
          <button
            type="submit"
            className="botao botao--perigo"
            disabled={deleting}
            aria-busy={deleting || undefined}
          >
            {deleting ? T.detail.deleting : T.detail.deleteTitle(name)}
          </button>
          <button
            ref={cancelRef}
            type="button"
            className="botao botao--secundario"
            disabled={deleting}
            onClick={() => dialogRef.current?.close()}
          >
            {T.cancel}
          </button>
        </form>
      </dialog>
    </>
  );
}
