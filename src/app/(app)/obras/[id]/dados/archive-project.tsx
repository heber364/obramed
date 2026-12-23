'use client';

import { unstable_rethrow } from 'next/navigation';
import { useActionState, useRef } from 'react';
import { IconeErro } from '@/app/icons';
import { arquivarObra, type EstadoDaObra } from '../../actions';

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
        Arquivar obra
      </button>

      <dialog ref={dialogoRef} className="dialogo" aria-labelledby="dialogo-arquivar-titulo">
        <form action={enviar} className="pilha">
          <input type="hidden" name="id" value={obraId} />
          <h2 id="dialogo-arquivar-titulo">Arquivar esta obra?</h2>
          <p>A {nome} sai da tela inicial e o link do dono da obra para de abrir.</p>
          <p>
            <strong>Lançamentos, diário e fotos continuam guardados.</strong>
          </p>
          {estado.falha && (
            <div className="aviso aviso--erro" role="alert">
              <IconeErro />
              <p>Não deu para arquivar. Tente de novo.</p>
            </div>
          )}
          <button
            type="submit"
            className="botao botao--perigo"
            disabled={arquivando}
            aria-busy={arquivando || undefined}
          >
            {arquivando ? 'Arquivando…' : 'Arquivar obra'}
          </button>
          <button
            ref={cancelarRef}
            type="button"
            className="botao botao--secundario"
            disabled={arquivando}
            onClick={() => dialogoRef.current?.close()}
          >
            Cancelar
          </button>
        </form>
      </dialog>
    </>
  );
}
