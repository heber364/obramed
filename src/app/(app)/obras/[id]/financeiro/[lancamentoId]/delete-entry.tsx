'use client';

import { unstable_rethrow } from 'next/navigation';
import { useActionState, useRef } from 'react';
import { IconeErro } from '@/app/icons';
import type { TipoDeLancamento } from '@/domain/entities';
import { money as T } from '@/i18n/pt-BR/money';
import { excluirLancamento, type EstadoDoLancamento } from '../actions';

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
  const nome = tipo === 'receita' ? T.kind.income.lower : T.kind.expense.lower;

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

  const mensagem = estado.erro ?? (estado.falha ? T.detail.deleteFailed : undefined);

  return (
    <>
      <button type="button" className="botao botao--perigo" onClick={abrir}>
        {T.detail.deleteTitle(nome)}
      </button>

      <dialog ref={dialogoRef} className="dialogo" aria-labelledby="dialogo-excluir-titulo">
        <form action={enviar} className="pilha">
          <input type="hidden" name="id" value={id} />
          <h2 id="dialogo-excluir-titulo">{T.detail.deleteDialogTitle(nome)}</h2>
          <p>
            <strong>{resumo}</strong>
          </p>
          <p>{T.detail.deleteHint}</p>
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
            {excluindo ? T.detail.deleting : T.detail.deleteTitle(nome)}
          </button>
          <button
            ref={cancelarRef}
            type="button"
            className="botao botao--secundario"
            disabled={excluindo}
            onClick={() => dialogoRef.current?.close()}
          >
            {T.cancel}
          </button>
        </form>
      </dialog>
    </>
  );
}
