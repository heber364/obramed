'use client';

import { useFormStatus } from 'react-dom';
import { SignOutIcon } from '@/app/icons';
import { signOut } from '@/auth/actions';
import { projects } from '@/i18n/pt-BR/projects';

const T = projects.signOut;

// "Sign out" button (issue 62). It is the only place that connects the screen to the
// signOut() action: moving the button or changing its shape means changing where
// <SignOutOfAccount /> appears or the format below.
//
// The form sends a POST to the Server Action, which checks the request origin (CSRF
// protection), deletes the session in the database and the cookie and goes back to
// /entrar. It never becomes a link (GET): a link can be opened by another site.
// No confirmation: signing out deletes nothing and signing in again is just typing the password.

export type SignOutFormat = 'botao' | 'cabecalho';

export function SignOutOfAccount({ format: format = 'botao' }: { format?: SignOutFormat }) {
  return (
    <form action={signOut}>
      <SignOutButton format={format} />
    </form>
  );
}

function SignOutButton({ format: format }: { format: SignOutFormat }) {
  const { pending: leaving } = useFormStatus();
  const text = leaving ? T.signingOut : format === 'botao' ? T.button : T.header;
  return (
    <button
      type="submit"
      className={format === 'botao' ? 'botao botao--secundario' : 'cabecalho-tela__link'}
      disabled={leaving}
      aria-busy={leaving || undefined}
    >
      {format === 'botao' && <SignOutIcon />}
      {text}
    </button>
  );
}
