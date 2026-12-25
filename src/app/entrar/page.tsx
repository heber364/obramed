import { signIn } from '@/auth/actions';
import { SignInFormView } from '../sign-in-form';
import { ProjectSign } from '../project-sign';
import { env } from '@/lib/env';
import { auth } from '@/i18n/pt-BR/auth';

const T = auth.signIn;

// Login with the OBRAMED brand (issue 67, "Site sign" direction).
export default function SignInPage() {
  return (
    <>
      <ProjectSign />
      <main className="acesso">
        <h1>{T.title}</h1>
        <SignInFormView action={signIn} forgotPasswordLink={env.EMAIL_VERIFICATION_REQUIRED} />
      </main>
    </>
  );
}
