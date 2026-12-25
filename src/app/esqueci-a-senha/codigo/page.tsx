import Link from 'next/link';
import { redirect } from 'next/navigation';
import { saveNewPassword } from '@/auth/password-reset-actions';
import { readResetEmail } from '@/auth/reset-cookie';
import { env } from '@/lib/env';
import { passwordReset } from '@/i18n/pt-BR/password-reset';
import { ProjectSign } from '../../project-sign';
import { NewPasswordForm } from './new-password-form';

const T = passwordReset.code;

// Reads the flag at request time, never at build time (no DATABASE_URL in the build).
export const dynamic = 'force-dynamic';

// Step 2 of the password reset (issue 212): code + new password. The email comes from a
// short cookie set in step 1, never from the URL. The text is the same for any email.
export default async function NewPasswordPage() {
  if (!env.EMAIL_VERIFICATION_REQUIRED) redirect('/entrar');
  if (!(await readResetEmail())) redirect('/esqueci-a-senha');
  return (
    <>
      <ProjectSign compact />
      <main className="acesso">
        <h1>{T.title}</h1>
        <p>{T.intro}</p>
        <NewPasswordForm action={saveNewPassword} />
        <div className="acesso__outra-conta">
          <Link href="/esqueci-a-senha" className="botao botao--secundario">
            {T.askAnother}
          </Link>
        </div>
      </main>
    </>
  );
}
