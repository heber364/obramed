'use client';

import { unstable_rethrow } from 'next/navigation';
import { useActionState, useRef } from 'react';
import { IconeErro } from '@/app/icons';
import { team as T } from '@/i18n/pt-BR/team';
import { removeMember, type MemberState } from './actions';
import { type Origin } from './crew-helpers';

/** "Tirar da equipe" with confirmation (D2-pessoa-sair). Does not delete old days. */
export function RemoveFromCrew({
  projectId,
  memberId,
  name,
  from,
}: {
  projectId: string;
  memberId: string;
  name: string;
  from: Origin;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);

  const [state, send, removing] = useActionState(
    async (previous: MemberState, form: FormData): Promise<MemberState> => {
      try {
        return await removeMember({}, form);
      } catch (error) {
        unstable_rethrow(error);
        return { error: T.errors.failed };
      }
    },
    {},
  );

  function open() {
    dialogRef.current?.showModal();
    cancelRef.current?.focus();
  }

  return (
    <div className="pilha depois-da-barra">
      <button type="button" className="botao botao--perigo" onClick={open}>
        {T.remove.button}
      </button>

      <dialog
        ref={dialogRef}
        className="dialogo"
        aria-labelledby="dialogo-tirar-titulo"
        aria-describedby="dialogo-tirar-texto"
      >
        <form action={send} className="pilha">
          <input type="hidden" name="obraId" value={projectId} />
          <input type="hidden" name="pessoaId" value={memberId} />
          {from && <input type="hidden" name="de" value={from} />}
          <h2 id="dialogo-tirar-titulo">{T.remove.title(name)}</h2>
          <p id="dialogo-tirar-texto">{T.remove.text}</p>
          <p className="campo__ajuda">{T.remove.hint}</p>
          {state.error && (
            <div className="aviso aviso--erro" role="alert">
              <IconeErro />
              <p>{state.error}</p>
            </div>
          )}
          <button
            type="submit"
            className="botao botao--perigo"
            disabled={removing}
            aria-busy={removing || undefined}
          >
            {removing ? T.remove.removing : T.remove.button}
          </button>
          <button
            ref={cancelRef}
            type="button"
            className="botao botao--secundario"
            disabled={removing}
            onClick={() => dialogRef.current?.close()}
          >
            {T.remove.cancel}
          </button>
        </form>
      </dialog>
    </div>
  );
}
