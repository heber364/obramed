'use client';

import { unstable_rethrow } from 'next/navigation';
import { useActionState, useRef } from 'react';
import { IconeErro } from '@/app/icones';
import { tirarPessoa, type EstadoDaPessoa } from './acoes';
import { TEXTOS_DA_EQUIPE, type Origem } from './textos';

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
        return { erro: TEXTOS_DA_EQUIPE.falha };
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
        Tirar da equipe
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
          <h2 id="dialogo-tirar-titulo">Tirar {nome} da equipe?</h2>
          <p id="dialogo-tirar-texto">
            Sai da lista de quem veio. Os dias em que esteve na obra continuam no diário com o nome.
          </p>
          <p className="campo__ajuda">Dá para pôr de volta em “Fora da equipe”.</p>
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
            {tirando ? 'Tirando…' : 'Tirar da equipe'}
          </button>
          <button
            ref={cancelarRef}
            type="button"
            className="botao botao--secundario"
            disabled={tirando}
            onClick={() => dialogoRef.current?.close()}
          >
            Cancelar
          </button>
        </form>
      </dialog>
    </div>
  );
}
