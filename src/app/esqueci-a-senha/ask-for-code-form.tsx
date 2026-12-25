'use client';

import { useActionState, useId, useState } from 'react';
import type { ResetState } from '@/auth/password-reset-actions';
import { auth } from '@/i18n/pt-BR/auth';
import { passwordReset } from '@/i18n/pt-BR/password-reset';
import { SubmitButton, TextField } from '../access-fields';

const T = passwordReset.request;

export function AskForCodeForm({
  action,
}: {
  action: (previous: ResetState, form: FormData) => Promise<ResetState>;
}) {
  const id = useId();
  const [email, setEmail] = useState('');
  const [state, submit, sending] = useActionState(action, {});

  return (
    <form action={submit} noValidate>
      {state.error && (
        <div className="aviso aviso--erro" role="alert">
          <div>
            <p className="aviso__titulo">{state.error}</p>
          </div>
        </div>
      )}
      <TextField
        id={`${id}-email`}
        name="email"
        label={auth.fields.emailLabel}
        type="email"
        autoComplete="email"
        inputMode="email"
        placeholder={auth.fields.emailPlaceholder}
        maxLength={254}
        value={email}
        onChange={setEmail}
        readOnly={sending}
      />
      <SubmitButton text={T.submit} sendingText={T.submitting} sending={sending} disabled={sending} />
    </form>
  );
}
