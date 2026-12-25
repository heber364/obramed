'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { requireSession } from '@/auth/require-session';
import { addCrewMember, editCrewMember, restoreCrewMember, removeCrewMember } from '@/domain/rules/crew';
import { data } from '@/infra/data';
import {
  lerFormularioDaPessoa,
  MENSAGENS_DA_PESSOA,
  type ErrosDaPessoa,
} from '@/app/(app)/equipe/validation';
import { team as T } from '@/i18n/pt-BR/team';
import { readOrigin, inCrew } from './crew-helpers';

// Crew actions (#73). Same pattern as the other features: requireSession(),
// zod, and only data().forCompany(session, ...). The crew belongs to the session's company;
// the project in the form only serves to go back to the right screen.

export interface MemberState {
  error?: string;
  errors?: ErrosDaPessoa;
}

const idSchema = z.uuid();

function summary(errors: ErrosDaPessoa): string {
  if (errors.nome === MENSAGENS_DA_PESSOA.nome && !errors.funcao && !errors.funcaoOutra)
    return MENSAGENS_DA_PESSOA.faltaNome;
  return T.errors.checkFields;
}

/** New person (without pessoaId) or edit. depois=outra goes back to "Nova pessoa". */
export async function saveMember(previous: MemberState, form: FormData): Promise<MemberState> {
  const session = await requireSession();
  const projectId = idSchema.safeParse(form.get('obraId'));
  if (!projectId.success) return { error: T.errors.noProject };
  const raw = form.get('pessoaId');
  const memberId = typeof raw === 'string' && raw !== '' ? idSchema.safeParse(raw) : undefined;
  if (memberId && !memberId.success) return { error: T.errors.noPerson };
  const read = lerFormularioDaPessoa(form);
  if (!read.ok) return { error: summary(read.erros), errors: read.erros };

  const result = await data().forCompany(session, (repos) =>
    memberId ? editCrewMember(repos, memberId.data, read.pessoa) : addCrewMember(repos, read.pessoa),
  );
  switch (result.status) {
    case 'invalida':
      return { error: T.errors.checkFields };
    case 'equipe_cheia':
      return { error: T.errors.full };
    case 'sem_pessoa':
      return { error: T.errors.noPerson };
    case 'salva': {
      const from = readOrigin(form.get('de'));
      revalidatePath(`/obras/${projectId.data}`, 'layout');
      if (!memberId && form.get('depois') === 'outra')
        redirect(inCrew(projectId.data, '/nova', from, 'outra'));
      redirect(inCrew(projectId.data, '', from, 'salva'));
    }
  }
}

/** "Tirar da equipe": archives. Old days keep the person. */
export async function removeMember(previous: MemberState, form: FormData): Promise<MemberState> {
  const session = await requireSession();
  const projectId = idSchema.safeParse(form.get('obraId'));
  const memberId = idSchema.safeParse(form.get('pessoaId'));
  if (!projectId.success || !memberId.success) return { error: T.errors.noPerson };
  const removed = await data().forCompany(session, (repos) => removeCrewMember(repos, memberId.data));
  if (!removed) return { error: T.errors.noPerson };
  revalidatePath(`/obras/${projectId.data}`, 'layout');
  redirect(inCrew(projectId.data, '', readOrigin(form.get('de')), 'tirada'));
}

/** "Pôr de volta", in the list of who is out of the crew. */
export async function bringBack(previous: MemberState, form: FormData): Promise<MemberState> {
  const session = await requireSession();
  const projectId = idSchema.safeParse(form.get('obraId'));
  const memberId = idSchema.safeParse(form.get('pessoaId'));
  if (!projectId.success || !memberId.success) return { error: T.errors.noPerson };
  const result = await data().forCompany(session, (repos) => restoreCrewMember(repos, memberId.data));
  if (result === 'equipe_cheia') return { error: T.errors.full };
  if (result === 'sem_pessoa') return { error: T.errors.noPerson };
  revalidatePath(`/obras/${projectId.data}`, 'layout');
  redirect(inCrew(projectId.data, '', readOrigin(form.get('de')), 'voltou'));
}
