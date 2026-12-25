'use client';

import { unstable_rethrow } from 'next/navigation';
import { useActionState, useRef } from 'react';
import { ErrorIcon } from '@/app/icons';
import { archiveProject, type ProjectState } from '../../actions';
import { projects } from '@/i18n/pt-BR/projects';

const T = projects.archive;

interface State extends ProjectState {
  failure?: boolean;
}

export function ArchiveProject({ projectId, name }: { projectId: string; name: string }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);

  const [state, send, archiving] = useActionState(async (previous: State, form: FormData): Promise<State> => {
    try {
      const response = await archiveProject({}, form);
      return response.error ? { failure: true } : response;
    } catch (error) {
      // The redirect after archiving arrives as a Next exception: let it through.
      unstable_rethrow(error);
      return { failure: true };
    }
  }, {});

  function open() {
    dialogRef.current?.showModal();
    // Focus starts on Cancel; Esc closes (<dialog> behavior).
    cancelRef.current?.focus();
  }

  return (
    <>
      <button type="button" className="botao botao--perigo" onClick={open}>
        {T.open}
      </button>

      <dialog ref={dialogRef} className="dialogo" aria-labelledby="dialogo-arquivar-titulo">
        <form action={send} className="pilha">
          <input type="hidden" name="id" value={projectId} />
          <h2 id="dialogo-arquivar-titulo">{T.dialogTitle}</h2>
          <p>{T.dialogBody(name)}</p>
          <p>
            <strong>{T.dialogKept}</strong>
          </p>
          {state.failure && (
            <div className="aviso aviso--erro" role="alert">
              <ErrorIcon />
              <p>{T.failure}</p>
            </div>
          )}
          <button
            type="submit"
            className="botao botao--perigo"
            disabled={archiving}
            aria-busy={archiving || undefined}
          >
            {archiving ? T.submitting : T.submit}
          </button>
          <button
            ref={cancelRef}
            type="button"
            className="botao botao--secundario"
            disabled={archiving}
            onClick={() => dialogRef.current?.close()}
          >
            {T.cancel}
          </button>
        </form>
      </dialog>
    </>
  );
}
