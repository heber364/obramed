'use client';

import { unstable_rethrow } from 'next/navigation';
import { useActionState } from 'react';
import { porDeVolta, type EstadoDaPessoa } from './actions';
import { TEXTOS_DA_EQUIPE, type Origem } from './texts';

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
        return { erro: TEXTOS_DA_EQUIPE.falha };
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
        aria-label={`Pôr ${nome} de volta na equipe`}
      >
        {enviando ? 'Pondo…' : 'Pôr de volta'}
      </button>
      {estado.erro && (
        <p className="campo__erro" role="alert">
          {estado.erro}
        </p>
      )}
    </form>
  );
}
