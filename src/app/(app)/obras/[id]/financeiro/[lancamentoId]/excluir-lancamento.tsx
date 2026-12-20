'use client';

import { unstable_rethrow } from 'next/navigation';
import { useActionState, useRef } from 'react';
import { IconeErro } from '@/app/icones';
import type { TipoDeLancamento } from '@/dominio/entidades';
import { excluirLancamento, type EstadoDoLancamento } from '../acoes';

interface Estado extends EstadoDoLancamento {
  falha?: boolean;
}

export function ExcluirLancamento({
  id,
  tipo,
  resumo,
}: {
  id: string;
  tipo: TipoDeLancamento;
  /** "R$ 1.480,00 · Material · 10/12/2026 · Cimento" */
  resumo: string;
}) {
  const dialogoRef = useRef<HTMLDialogElement>(null);
  const cancelarRef = useRef<HTMLButtonElement>(null);
  const nome = tipo === 'receita' ? 'receita' : 'despesa';

  const [estado, enviar, excluindo] = useActionState(
    async (_anterior: Estado, form: FormData): Promise<Estado> => {
      try {
        const resposta = await excluirLancamento({}, form);
        return { ...resposta, falha: !resposta.erro };
      } catch (erro) {
        // O redirect depois de excluir chega como exceção do Next: deixa passar.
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

  const mensagem = estado.erro ?? (estado.falha ? 'Não deu para excluir. Tente de novo.' : undefined);

  return (
    <>
      <button type="button" className="botao botao--perigo" onClick={abrir}>
        Excluir {nome}
      </button>

      <dialog ref={dialogoRef} className="dialogo" aria-labelledby="dialogo-excluir-titulo">
        <form action={enviar} className="pilha">
          <input type="hidden" name="id" value={id} />
          <h2 id="dialogo-excluir-titulo">Excluir esta {nome}?</h2>
          <p>
            <strong>{resumo}</strong>
          </p>
          <p>O saldo e o total gasto mudam na hora. Fica registrado quem excluiu e quando.</p>
          {mensagem && (
            <div className="aviso aviso--erro" role="alert">
              <IconeErro />
              <p>{mensagem}</p>
            </div>
          )}
          <button
            type="submit"
            className="botao botao--perigo"
            disabled={excluindo}
            aria-busy={excluindo || undefined}
          >
            {excluindo ? 'Excluindo…' : `Excluir ${nome}`}
          </button>
          <button
            ref={cancelarRef}
            type="button"
            className="botao botao--secundario"
            disabled={excluindo}
            onClick={() => dialogoRef.current?.close()}
          >
            Cancelar
          </button>
        </form>
      </dialog>
    </>
  );
}
