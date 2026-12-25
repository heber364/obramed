'use client';

import { useActionState, useId, useState } from 'react';
import type { ResetState } from '@/auth/password-reset-actions';
import { passwordReset } from '@/i18n/pt-BR/password-reset';
import { PasswordField, SubmitButton, TextField } from '../../access-fields';

const T = passwordReset.code;

export function NewPasswordForm({
  action,
}: {
  action: (previous: ResetState, form: FormData) => Promise<ResetState>;
}) {
  const id = useId();
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [state, submit, sending] = useActionState(async (previous: ResetState, form: FormData) => {
    const response = await action(previous, form);
    // A server error clears the passwords; the code stays so the person can fix a typo.
    if (response.error) {
      setPassword('');
      setConfirmation('');
    }
    return response;
  }, {});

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
        id={`${id}-code`}
        name="code"
        label={T.codeLabel}
        help={T.codeHelp}
        value={code}
        onChange={(v) => setCode(v.replace(/\D/g, '').slice(0, 6))}
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        readOnly={sending}
      />
      <PasswordField
        id={`${id}-password`}
        name="password"
        label={T.passwordLabel}
        help={T.passwordHelp}
        autoComplete="new-password"
        maxLength={128}
        value={password}
        onChange={setPassword}
        readOnly={sending}
      />
      <PasswordField
        id={`${id}-confirmation`}
        name="confirmation"
        label={T.confirmLabel}
        autoComplete="new-password"
        maxLength={128}
        value={confirmation}
        onChange={setConfirmation}
        readOnly={sending}
      />
      <SubmitButton text={T.submit} sendingText={T.submitting} sending={sending} disabled={sending} />
    </form>
  );
}
