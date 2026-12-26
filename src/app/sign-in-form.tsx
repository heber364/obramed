'use client';

// Site-sign login form (issue 67). The 4 states:
// 1. invalid field: checked here before sending; focus goes to the first one;
// 2. server error: red alert, the email stays, the password is cleared and gets focus;
// 3. loading: "Signing in…", read-only fields, "Create account" disabled;
// 4. locked out: orange alert and the button disabled until the email changes.
import Link from 'next/link';
import { startTransition, useActionState, useEffect, useId, useRef, useState } from 'react';
import type { FormState } from '@/auth/actions';
import { serverNotice, checkSignIn, firstWithError, type SignInField, type Errors } from './access';
import { TopNotice, SubmitButton, PasswordField, TextField } from './access-fields';
import { auth as T } from '@/i18n/pt-BR/auth';

type Action = (previous: FormState, form: FormData) => Promise<FormState>;

const ORDER: readonly SignInField[] = ['email', 'senha'];

export function SignInFormView({
  action: action,
  forgotPasswordLink = false,
}: {
  action: Action;
  /** Shows "Esqueci minha senha" (issue 212), only when the email flow is on. */
  forgotPasswordLink?: boolean;
}) {
  const id = useId();
  const idOf = (field: SignInField) => `${id}-${field}`;
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<Errors<SignInField>>({});
  const [tried, setTried] = useState(false);
  const [blockedEmail, setBlockedEmail] = useState<string>();
  const focusPassword = useRef(false);

  // After a server error, the password is cleared. On a password error it gets
  // focus; on a lockout, the button stays disabled while the email is the same.
  const [state, submit, sending] = useActionState(async (previous: FormState, form: FormData) => {
    const response = await action(previous, form);
    const notice = serverNotice(response.error);
    if (notice) {
      setPassword('');
      if (notice.type === 'bloqueado') setBlockedEmail(String(form.get('email') ?? ''));
      else focusPassword.current = true;
    }
    return response;
  }, {});

  useEffect(() => {
    if (!focusPassword.current) return;
    focusPassword.current = false;
    document.getElementById(`${id}-senha`)?.focus();
  }, [state, id]);

  const notice = serverNotice(state.error);
  const blocked = notice?.type === 'bloqueado' && blockedEmail === email;

  function change(field: SignInField, amount: string) {
    const fields = { email, senha: password, [field]: amount };
    if (field === 'email') setEmail(amount);
    else setPassword(amount);
    if (tried) setErrors(checkSignIn(fields));
  }

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    // Submit through JavaScript so React does not clear the form after the
    // response (the email must stay).
    event.preventDefault();
    if (sending || blocked) return;
    const foundItems = checkSignIn({ email, senha: password });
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

  return (
    <>
      <form action={submit} onSubmit={onSubmit} noValidate>
        <TopNotice notice={notice} />
        <TextField
          id={idOf('email')}
          name="email"
          label={T.fields.emailLabel}
          type="email"
          autoComplete="email"
          inputMode="email"
          placeholder={T.fields.emailPlaceholder}
          maxLength={254}
          value={email}
          onChange={(v) => change('email', v)}
          error={errors.email}
          readOnly={sending}
        />
        <PasswordField
          id={idOf('senha')}
          name="senha"
          label={T.fields.passwordLabel}
          autoComplete="current-password"
          maxLength={128}
          value={password}
          onChange={(v) => change('senha', v)}
          error={errors.senha}
          readOnly={sending}
        />
        <SubmitButton
          text={T.signIn.submit}
          sendingText={T.signIn.submitting}
          sending={sending}
          disabled={blocked}
        />
      </form>
      {forgotPasswordLink && (
        <p>
          <Link
            href="/esqueci-a-senha"
            aria-disabled={sending || undefined}
            tabIndex={sending ? -1 : undefined}
            onClick={(e) => {
              if (sending) e.preventDefault();
            }}
          >
            {T.signIn.forgotPassword}
          </Link>
        </p>
      )}
      <div className="acesso__outra-conta">
        <p>{T.signIn.noAccount}</p>
        <Link
          href="/cadastro"
          className="botao botao--secundario"
          aria-disabled={sending || undefined}
          tabIndex={sending ? -1 : undefined}
          onClick={(e) => {
            if (sending) e.preventDefault();
          }}
        >
          {T.signIn.createAccount}
        </Link>
      </div>
    </>
  );
}
