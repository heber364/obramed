import Link from 'next/link';
import { redirect } from 'next/navigation';
import { askForResetCode } from '@/auth/password-reset-actions';
import { env } from '@/lib/env';
import { passwordReset } from '@/i18n/pt-BR/password-reset';
import { ProjectSign } from '../project-sign';
import { AskForCodeForm } from './ask-for-code-form';

const T = passwordReset.request;

// Reads the flag at request time, never at build time (no DATABASE_URL in the build).
export const dynamic = 'force-dynamic';

// Step 1 of the password reset (issue 212): the email. Only behind the same flag as the
// email confirmation (issue 211).
export default function ForgotPasswordPage() {
  if (!env.EMAIL_VERIFICATION_REQUIRED) redirect('/entrar');
  return (
    <>
      <ProjectSign compact />
      <main className="acesso">
        <h1>{T.title}</h1>
        <p>{T.intro}</p>
        <AskForCodeForm action={askForResetCode} />
        <div className="acesso__outra-conta">
          <Link href="/entrar" className="botao botao--secundario">
            {T.backToSignIn}
          </Link>
        </div>
      </main>
    </>
  );
}
