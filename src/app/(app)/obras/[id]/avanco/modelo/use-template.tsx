'use client';

import { unstable_rethrow } from 'next/navigation';
import { useActionState } from 'react';
import { IconeErro } from '@/app/icons';
import { usarModeloDeCasaTerrea, type EstadoDasEtapas } from '../actions';

export function UsarModelo({ obraId }: { obraId: string }) {
  const [estado, enviar, salvando] = useActionState(
    async (_anterior: EstadoDasEtapas, form: FormData): Promise<EstadoDasEtapas> => {
      try {
        return await usarModeloDeCasaTerrea({}, form);
      } catch (erro) {
        // O redirect depois de criar chega como exceção do Next: deixa passar.
        unstable_rethrow(erro);
        return { erro: 'Não deu para criar as etapas. Tente de novo.' };
      }
    },
    {},
  );

  return (
    <form action={enviar} className="barra-acoes">
      <input type="hidden" name="obraId" value={obraId} />
      {estado.erro && (
        <div className="aviso aviso--erro" role="alert">
          <IconeErro />
          <p>{estado.erro}</p>
        </div>
      )}
      <button type="submit" className="botao" disabled={salvando} aria-busy={salvando || undefined}>
        {salvando ? 'Salvando…' : 'Usar estas etapas'}
      </button>
    </form>
  );
}
