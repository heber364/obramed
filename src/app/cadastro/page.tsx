import { signUp } from '@/auth/actions';
import { SignUpFormView } from '../sign-up-form';
import { ProjectSign } from '../project-sign';
import { auth } from '@/i18n/pt-BR/auth';

const T = auth.signUp;

// Sign-up with the compact plate (issue 67).
export default function SignUpPage() {
  return (
    <>
      <ProjectSign compact />
      <main className="acesso">
        <h1>{T.title}</h1>
        <SignUpFormView action={signUp} />
      </main>
    </>
  );
}
