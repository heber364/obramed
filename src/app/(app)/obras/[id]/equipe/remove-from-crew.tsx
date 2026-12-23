'use client';

import { unstable_rethrow } from 'next/navigation';
import { useActionState, useRef } from 'react';
import { IconeErro } from '@/app/icons';
import { team as T } from '@/i18n/pt-BR/team';
import { tirarPessoa, type EstadoDaPessoa } from './actions';
import { type Origem } from './crew-helpers';

/** "Tirar da equipe" com confirmação (D2-pessoa-sair). Não apaga os dias antigos. */
export function TirarDaEquipe({
  obraId,
  pessoaId,
  nome,
  de,
}: {
  obraId: string;
  pessoaId: string;
  nome: string;
  de: Origem;
}) {
  const dialogoRef = useRef<HTMLDialogElement>(null);
  const cancelarRef = useRef<HTMLButtonElement>(null);

  const [estado, enviar, tirando] = useActionState(
    async (_anterior: EstadoDaPessoa, form: FormData): Promise<EstadoDaPessoa> => {
      try {
        return await tirarPessoa({}, form);
      } catch (erro) {
        unstable_rethrow(erro);
        return { erro: T.errors.failed };
      }
    },
    {},
  );

  function abrir() {
    dialogoRef.current?.showModal();
    cancelarRef.current?.focus();
  }

  return (
    <div className="pilha depois-da-barra">
      <button type="button" className="botao botao--perigo" onClick={abrir}>
        {T.remove.button}
      </button>

      <dialog
        ref={dialogoRef}
        className="dialogo"
        aria-labelledby="dialogo-tirar-titulo"
        aria-describedby="dialogo-tirar-texto"
      >
        <form action={enviar} className="pilha">
          <input type="hidden" name="obraId" value={obraId} />
          <input type="hidden" name="pessoaId" value={pessoaId} />
          {de && <input type="hidden" name="de" value={de} />}
          <h2 id="dialogo-tirar-titulo">{T.remove.title(nome)}</h2>
          <p id="dialogo-tirar-texto">{T.remove.text}</p>
          <p className="campo__ajuda">{T.remove.hint}</p>
          {estado.erro && (
            <div className="aviso aviso--erro" role="alert">
              <IconeErro />
              <p>{estado.erro}</p>
            </div>
          )}
          <button
            type="submit"
            className="botao botao--perigo"
            disabled={tirando}
            aria-busy={tirando || undefined}
          >
            {tirando ? T.remove.removing : T.remove.button}
          </button>
          <button
            ref={cancelarRef}
            type="button"
            className="botao botao--secundario"
            disabled={tirando}
            onClick={() => dialogoRef.current?.close()}
          >
            {T.remove.cancel}
          </button>
        </form>
      </dialog>
    </div>
  );
}
