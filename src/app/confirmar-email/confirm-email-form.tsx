'use client';

import { useActionState, useEffect, useId, useState } from 'react';
import type { ConfirmState } from '@/auth/email-actions';
import { emailConfirmation as T } from '@/i18n/pt-BR/email-confirmation';
import { SubmitButton, TextField } from '../access-fields';

type ConfirmAction = (previous: ConfirmState, form: FormData) => Promise<ConfirmState>;

const RESEND_SECONDS = 60;

export function ConfirmEmailForm({
  confirm,
  resend,
  resendAt,
}: {
  confirm: ConfirmAction;
  resend: () => Promise<ConfirmState>;
  /** When the server accepts another code (ms since 1970); 0 if it already does. */
  resendAt: number;
}) {
  const id = useId();
  const [code, setCode] = useState('');
  const [state, submit, sending] = useActionState(confirm, {});
  const [resendState, askAgain, resending] = useActionState(async () => resend(), {} as ConfirmState);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const availableAt = Math.max(resendAt, resendState.resent ? resendState.resent + RESEND_SECONDS * 1000 : 0);
  const secondsLeft = Math.max(0, Math.ceil((availableAt - now) / 1000));
  const error = state.error ?? resendState.error;

  return (
    <>
      <form action={submit} noValidate>
        {error && (
          <div className="aviso aviso--erro" role="alert">
            <div>
              <p className="aviso__titulo">{error}</p>
            </div>
          </div>
        )}
        {resendState.resent && !resendState.error && (
          <p role="status" className="campo__ajuda">
            {T.resent}
          </p>
        )}
        <TextField
          id={`${id}-codigo`}
          name="codigo"
          label={T.codeLabel}
          help={T.codeHelp}
          value={code}
          onChange={(v) => setCode(v.replace(/\D/g, '').slice(0, 6))}
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
        />
        <SubmitButton text={T.submit} sendingText={T.submitting} sending={sending} />
      </form>
      <form action={askAgain}>
        <button type="submit" className="botao botao--secundario" disabled={resending || secondsLeft > 0}>
          {resending ? T.resending : secondsLeft > 0 ? T.resendIn(secondsLeft) : T.resend}
        </button>
      </form>
    </>
  );
}
