import { redirect } from 'next/navigation';
import { currentSession } from '@/auth/session';
import { RESEND_COOLDOWN_MS } from '@/auth/email-code';
import { confirmEmail, resendEmailCode } from '@/auth/email-actions';
import { data } from '@/infra/data';
import { env } from '@/lib/env';
import { emailConfirmation as T } from '@/i18n/pt-BR/email-confirmation';
import { ProjectSign } from '../project-sign';
import { SignOutOfAccount } from '../(app)/sign-out-button';
import { ConfirmEmailForm } from './confirm-email-form';

// Screen of the 6-digit code (issue 211). It only needs a session, not a confirmed
// email: it is where an unconfirmed session lands. It never shows the code or the address.
export default async function ConfirmEmailPage() {
  const session = await currentSession();
  if (!session) redirect('/entrar');
  const user = await data().users.findById(session.userId);
  if (!env.EMAIL_VERIFICATION_REQUIRED || !user || user.emailVerifiedAt) redirect('/obras');

  const last = await data().emailCodes.findActive(user.id, 'confirmar_email', new Date());
  const resendAt = last ? last.createdAt.getTime() + RESEND_COOLDOWN_MS : 0;

  return (
    <>
      <ProjectSign />
      <main className="acesso">
        <h1>{T.title}</h1>
        <p>{T.intro}</p>
        <ConfirmEmailForm confirm={confirmEmail} resend={resendEmailCode} resendAt={resendAt} />
        <SignOutOfAccount />
      </main>
    </>
  );
}
