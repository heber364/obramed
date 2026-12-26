import 'server-only';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { cache, type ReactNode } from 'react';
import { requireSession } from '@/auth/require-session';
import { LockIcon } from '@/app/icons';
import { companyPlan } from '@/domain/rules/projects';
import { data } from '@/infra/data';
import { plans as T } from '@/i18n/pt-BR/plans';
import { PLAN_ROUTE, READ_ONLY } from './helpers';

// View-only project (issue 75, Pl-so-consulta): after going back to Free, the
// projects beyond the 3rd stay to look at, changing nothing. The database already refuses
// writes (error OB002); these pieces make that clear before the person tries.

/** Is the project view only? One read per request, even when called in several places. */
export const projectIsReadOnly = cache(async (projectId: string): Promise<boolean> => {
  const session = await requireSession();
  const plan = await data().forCompany(session, (repos) => companyPlan(repos));
  return plan.readOnly.has(projectId);
});

/** Screens that only exist to change the project: with a view-only project, they go back to it. */
export async function requireEditableProject(projectId: string): Promise<void> {
  if (await projectIsReadOnly(projectId)) redirect(`/obras/${projectId}`);
}

/** Strip below the project header. */
export function ReadOnlyBanner() {
  return (
    <div className="faixa-do-plano" role="status">
      <LockIcon />
      <div className="faixa-do-plano__texto">
        <p>{READ_ONLY}</p>
        <Link href={PLAN_ROUTE}>{T.viewMyPlan}</Link>
      </div>
    </div>
  );
}

/** Button to change the project: disabled when the project is view only. */
export function EditLink({
  readOnly: soConsulta,
  href,
  className,
  children,
  ...rest
}: {
  readOnly: boolean;
  href: string;
  className: string;
  children?: ReactNode;
  'aria-label'?: string;
}) {
  if (soConsulta)
    return (
      <span className={className} aria-disabled="true" aria-label={rest['aria-label']}>
        {children}
      </span>
    );
  return (
    <Link className={className} href={href} aria-label={rest['aria-label']}>
      {children}
    </Link>
  );
}
