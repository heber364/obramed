'use client';

import { unstable_rethrow } from 'next/navigation';
import { useActionState } from 'react';
import { ErrorIcon } from '@/app/icons';
import { progress as T } from '@/i18n/pt-BR/progress';
import { applySingleStoryHouseTemplate, type StagesState } from '../actions';

export function UseTemplate({ projectId }: { projectId: string }) {
  const [state, send, saving] = useActionState(
    async (previous: StagesState, form: FormData): Promise<StagesState> => {
      try {
        return await applySingleStoryHouseTemplate({}, form);
      } catch (error) {
        // The redirect after creating arrives as a Next exception: let it through.
        unstable_rethrow(error);
        return { error: T.template.createFailed };
      }
    },
    {},
  );

  return (
    <form action={send} className="barra-acoes">
      <input type="hidden" name="obraId" value={projectId} />
      {state.error && (
        <div className="aviso aviso--erro" role="alert">
          <ErrorIcon />
          <p>{state.error}</p>
        </div>
      )}
      <button type="submit" className="botao" disabled={saving} aria-busy={saving || undefined}>
        {saving ? T.saving : T.template.use}
      </button>
    </form>
  );
}
