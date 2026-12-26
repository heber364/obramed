'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { requireSession } from '@/auth/require-session';
import { createProjectWithinLimit } from '@/domain/rules/projects';
import { PlanLimit } from '@/domain/rules/plans';
import { archiveProject as arquivarObraERevogarLink } from '@/domain/rules/owner-link';
import { data } from '@/infra/data';
import { projects } from '@/i18n/pt-BR/projects';
import { readProjectForm, type FieldErrors } from './validation';

const T = projects.actions;

// Pattern of every action: 1. requireSession()  2. validate with zod
// 3. read/write only through data().forCompany(session, ...). The company comes from the session,
// never from the form.

export interface ProjectState {
  /** General message, shown at the top of the form. */
  error?: string;
  /** One error per field, to mark the field in red. */
  errors?: FieldErrors;
  /** The plan already has an active project: the screen shows which. */
  limit?: { activeProject?: { id: string; name: string } };
}

// After writing, each action redirects: the redirect stays outside forCompany,
// so the transaction has already ended.

const idSchema = z.uuid();

/** The form fields (in Portuguese) become the domain fields. */
function toDomain(o: {
  name: string;
  startDate: string;
  address: string | null;
  amountExpectedCents: number | null;
}) {
  return {
    name: o.name,
    startDate: o.startDate,
    address: o.address,
    plannedValueCents: o.amountExpectedCents,
  };
}

function errorsSummary(errors: FieldErrors): string {
  const n = Object.keys(errors).length;
  return n === 1 ? T.checkRedField : T.checkRedFields(n);
}

export async function createProject(previous: ProjectState, form: FormData): Promise<ProjectState> {
  const session = await requireSession();
  const read = readProjectForm(form);
  if (!read.ok) return { error: errorsSummary(read.errors), errors: read.errors };

  let result;
  try {
    result = await data().forCompany(session, (repos) =>
      createProjectWithinLimit(repos, toDomain(read.project)),
    );
  } catch (error) {
    //     // Another request created a project at the same instant and the database held this one back.
    if (error instanceof PlanLimit) return { limit: { activeProject: undefined } };
    throw error;
  }
  if (!result.ok) {
    const active = result.activeProject;
    return { limit: { activeProject: active && { id: active.id, name: active.name } } };
  }

  revalidatePath('/obras');
  redirect(`/obras/${result.project.id}?criada=1`);
}

export async function changeProject(previous: ProjectState, form: FormData): Promise<ProjectState> {
  const session = await requireSession();
  const id = idSchema.safeParse(form.get('id'));
  if (!id.success) return { error: T.notFound };
  const read = readProjectForm(form);
  if (!read.ok) return { error: errorsSummary(read.errors), errors: read.errors };

  const project = await data().forCompany(session, (repos) =>
    repos.projects.update(id.data, toDomain(read.project)),
  );
  if (!project) return { error: T.notFound };

  revalidatePath('/obras');
  redirect(`/obras/${project.id}/dados?salvos=1`);
}

export async function archiveProject(previous: ProjectState, form: FormData): Promise<ProjectState> {
  const session = await requireSession();
  const id = idSchema.safeParse(form.get('id'));
  if (!id.success) return { error: T.notFound };

  const archived = await data().forCompany(session, (repos) => arquivarObraERevogarLink(repos, id.data));
  if (!archived) return { error: T.notFound };

  revalidatePath('/obras');
  redirect('/obras?arquivada=1');
}
