'use client';

import { unstable_rethrow } from 'next/navigation';
import { useActionState } from 'react';
import { team as T } from '@/i18n/pt-BR/team';
import { bringBack, type MemberState } from './actions';
import { type Origin } from './crew-helpers';

export function BringBack({
  projectId,
  memberId,
  name,
  from,
}: {
  projectId: string;
  memberId: string;
  name: string;
  from: Origin;
}) {
  const [state, send, sending] = useActionState(
    async (previous: MemberState, form: FormData): Promise<MemberState> => {
      try {
        return await bringBack({}, form);
      } catch (error) {
        unstable_rethrow(error);
        return { error: T.errors.failed };
      }
    },
    {},
  );
  return (
    <form action={send} className="equipe__volta">
      <input type="hidden" name="obraId" value={projectId} />
      <input type="hidden" name="pessoaId" value={memberId} />
      {from && <input type="hidden" name="de" value={from} />}
      <button
        type="submit"
        className="botao botao--secundario botao--compacto"
        disabled={sending}
        aria-busy={sending || undefined}
        aria-label={T.out.bringBackLabel(name)}
      >
        {sending ? T.out.bringingBack : T.out.bringBack}
      </button>
      {state.error && (
        <p className="campo__erro" role="alert">
          {state.error}
        </p>
      )}
    </form>
  );
}
