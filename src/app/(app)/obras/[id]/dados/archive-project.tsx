'use client';

import { unstable_rethrow } from 'next/navigation';
import { useActionState, useRef } from 'react';
import { IconeErro } from '@/app/icons';
import { arquivarObra, type EstadoDaObra } from '../../actions';
import { projects } from '@/i18n/pt-BR/projects';

const T = projects.archive;

interface Estado extends EstadoDaObra {
  falha?: boolean;
}

export function ArquivarObra({ obraId, nome }: { obraId: string; nome: string }) {
  const dialogoRef = useRef<HTMLDialogElement>(null);
  const cancelarRef = useRef<HTMLButtonElement>(null);

  const [estado, enviar, arquivando] = useActionState(
    async (_anterior: Estado, form: FormData): Promise<Estado> => {
      try {
        const resposta = await arquivarObra({}, form);
        return resposta.erro ? { falha: true } : resposta;
      } catch (erro) {
        // O redirect depois de arquivar chega como exceção do Next: deixa passar.
        unstable_rethrow(erro);
        return { falha: true };
      }
    },
    {},
  );

  function abrir() {
    dialogoRef.current?.showModal();
    // O foco começa em Cancelar; Esc fecha (comportamento do <dialog>).
    cancelarRef.current?.focus();
  }

  return (
    <>
      <button type="button" className="botao botao--perigo" onClick={abrir}>
        {T.open}
      </button>

      <dialog ref={dialogoRef} className="dialogo" aria-labelledby="dialogo-arquivar-titulo">
        <form action={enviar} className="pilha">
          <input type="hidden" name="id" value={obraId} />
          <h2 id="dialogo-arquivar-titulo">{T.dialogTitle}</h2>
          <p>{T.dialogBody(nome)}</p>
          <p>
            <strong>{T.dialogKept}</strong>
          </p>
          {estado.falha && (
            <div className="aviso aviso--erro" role="alert">
              <IconeErro />
              <p>{T.failure}</p>
            </div>
          )}
          <button
            type="submit"
            className="botao botao--perigo"
            disabled={arquivando}
            aria-busy={arquivando || undefined}
          >
            {arquivando ? T.submitting : T.submit}
          </button>
          <button
            ref={cancelarRef}
            type="button"
            className="botao botao--secundario"
            disabled={arquivando}
            onClick={() => dialogoRef.current?.close()}
          >
            {T.cancel}
          </button>
        </form>
      </dialog>
    </>
  );
}
