'use client';

import { unstable_rethrow } from 'next/navigation';
import { useActionState } from 'react';
import { team as T } from '@/i18n/pt-BR/team';
import { porDeVolta, type EstadoDaPessoa } from './actions';
import { type Origem } from './crew-helpers';

export function PorDeVolta({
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
  const [estado, enviar, enviando] = useActionState(
    async (_anterior: EstadoDaPessoa, form: FormData): Promise<EstadoDaPessoa> => {
      try {
        return await porDeVolta({}, form);
      } catch (erro) {
        unstable_rethrow(erro);
        return { erro: T.errors.failed };
      }
    },
    {},
  );
  return (
    <form action={enviar} className="equipe__volta">
      <input type="hidden" name="obraId" value={obraId} />
      <input type="hidden" name="pessoaId" value={pessoaId} />
      {de && <input type="hidden" name="de" value={de} />}
      <button
        type="submit"
        className="botao botao--secundario botao--compacto"
        disabled={enviando}
        aria-busy={enviando || undefined}
        aria-label={T.out.bringBackLabel(nome)}
      >
        {enviando ? T.out.bringingBack : T.out.bringBack}
      </button>
      {estado.erro && (
        <p className="campo__erro" role="alert">
          {estado.erro}
        </p>
      )}
    </form>
  );
}
