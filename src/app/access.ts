// Rules of the login and sign-up screen (issue 67) that do not depend on the
// browser: the texts, the field checks before sending and the reading of the
// message the server returns. They live here so tests can check the exact texts
// without opening a browser.
//
// The check here only helps whoever types: the server checks everything again with
// zod (src/auth/validation.ts) and it is the one that decides.

import { auth } from '@/i18n/pt-BR/auth';

// Messages that src/auth/actions.ts returns on login. The screen only reads them.
export const LOGIN_ERROR: string = auth.server.wrongLogin;
export const BLOCK_ERROR: string = auth.server.blocked;

export const PASSWORD_MIN = 10;

export type SignInField = 'email' | 'senha';
export type SignUpField = 'nome' | 'empresa' | 'email' | 'senha';
export type Errors<C extends string> = Partial<Record<C, string>>;

// Needs something before the @, something after it and a dot with at least two letters
// at the end (name@email.com). No space anywhere.
const EMAIL_FORMAT = /^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$/;

export function validEmail(email: string): boolean {
  return EMAIL_FORMAT.test(email.trim());
}

export function checkSignIn(fields: { email: string; senha: string }): Errors<SignInField> {
  const errors: Errors<SignInField> = {};
  if (!validEmail(fields.email)) errors.email = auth.errors.invalidEmail;
  if (fields.senha.length === 0) errors.senha = auth.errors.passwordEmpty;
  return errors;
}

export function checkSignUp(fields: Record<SignUpField, string>): Errors<SignUpField> {
  const errors: Errors<SignUpField> = {};
  if (fields.nome.trim().length === 0) errors.nome = auth.errors.nameEmpty;
  if (fields.empresa.trim().length === 0) errors.empresa = auth.errors.companyEmpty;
  if (!validEmail(fields.email)) errors.email = auth.errors.invalidEmail;
  if (fields.senha.length < PASSWORD_MIN) errors.senha = auth.errors.passwordShort;
  return errors;
}

/** The first field with an error, in the order they appear on the screen. */
export function firstWithError<C extends string>(order: readonly C[], errors: Errors<C>): C | undefined {
  return order.find((field) => errors[field]);
}

export interface ServerNotice {
  type: 'erro' | 'bloqueado';
  title: string;
  detail?: string;
}

/** Turns the server message into the alert at the top of the form. */
export function serverNotice(error: string | undefined): ServerNotice | undefined {
  if (!error) return undefined;
  if (error === LOGIN_ERROR) {
    return { type: 'erro', title: error, detail: auth.server.wrongLoginDetail };
  }
  if (error === BLOCK_ERROR) {
    return { type: 'bloqueado', title: auth.server.blockedTitle, detail: auth.server.blockedDetail };
  }
  return { type: 'erro', title: error };
}
