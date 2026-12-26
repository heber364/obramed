'use client';

// Site-sign sign-up form (issue 67). Same states as login: invalid field checked
// before sending, server alert (the fields stay filled and focus goes to the
// email) and "Creating account…".
import Link from 'next/link';
import { startTransition, useActionState, useEffect, useId, useState } from 'react';
import type { FormState } from '@/auth/actions';
import { serverNotice, checkSignUp, firstWithError, type SignUpField, type Errors } from './access';
import { TopNotice, SubmitButton, PasswordField, TextField } from './access-fields';
import { auth as T } from '@/i18n/pt-BR/auth';

type Action = (previous: FormState, form: FormData) => Promise<FormState>;

const ORDER: readonly SignUpField[] = ['nome', 'empresa', 'email', 'senha'];
const EMPTY: Record<SignUpField, string> = { nome: '', empresa: '', email: '', senha: '' };

export function SignUpFormView({ action: action }: { action: Action }) {
  const [state, submit, sending] = useActionState(action, {});
  const id = useId();
  const idOf = (field: SignUpField) => `${id}-${field}`;
  const [fields, setFields] = useState(EMPTY);
  const [errors, setErrors] = useState<Errors<SignUpField>>({});
  const [tried, setTried] = useState(false);

  // Server error (almost always the email): focus goes to the email.
  useEffect(() => {
    if (state.error) document.getElementById(`${id}-email`)?.focus();
  }, [state, id]);

  function change(field: SignUpField, amount: string) {
    const newOnes = { ...fields, [field]: amount };
    setFields(newOnes);
    if (tried) setErrors(checkSignUp(newOnes));
  }

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    // Submit through JavaScript so React does not clear the fields after the response.
    event.preventDefault();
    if (sending) return;
    const foundItems = checkSignUp(fields);
    setTried(true);
    setErrors(foundItems);
    const first = firstWithError(ORDER, foundItems);
    if (first) {
      document.getElementById(idOf(first))?.focus();
      return;
    }
    const form = new FormData(event.currentTarget);
    startTransition(() => submit(form));
  }

  const common = (field: SignUpField) => ({
    id: idOf(field),
    name: field,
    value: fields[field],
    onChange: (v: string) => change(field, v),
    error: errors[field],
    readOnly: sending,
  });

  return (
    <>
      <form action={submit} onSubmit={onSubmit} noValidate>
        <TopNotice notice={serverNotice(state.error)} />
        <TextField {...common('nome')} label={T.signUp.nameLabel} autoComplete="name" maxLength={120} />
        <TextField
          {...common('empresa')}
          label={T.signUp.companyLabel}
          autoComplete="organization"
          placeholder={T.signUp.companyPlaceholder}
          maxLength={120}
        />
        <TextField
          {...common('email')}
          label={T.fields.emailLabel}
          type="email"
          autoComplete="email"
          inputMode="email"
          placeholder={T.fields.emailPlaceholder}
          maxLength={254}
        />
        <PasswordField
          {...common('senha')}
          label={T.fields.passwordLabel}
          autoComplete="new-password"
          maxLength={128}
          help={T.signUp.passwordHelp}
        />
        <SubmitButton text={T.signUp.submit} sendingText={T.signUp.submitting} sending={sending} />
      </form>
      <p className="acesso__trocar">
        {T.signUp.haveAccount}{' '}
        <Link
          href="/entrar"
          aria-disabled={sending || undefined}
          tabIndex={sending ? -1 : undefined}
          onClick={(e) => {
            if (sending) e.preventDefault();
          }}
        >
          {T.signUp.signIn}
        </Link>
      </p>
    </>
  );
}
