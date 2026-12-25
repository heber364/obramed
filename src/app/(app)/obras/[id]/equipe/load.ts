import 'server-only';
import { notFound } from 'next/navigation';
import { requireSession } from '@/auth/require-session';
import type { Project, CrewMember } from '@/domain/entities';
import { data } from '@/infra/data';

// Reads of the crew screens (#73). The crew belongs to the session's company; the project
// only gives the header name and the way back to the diary. A project that is archived or
// from another company gives the screen "Essa obra não está mais aqui".

export async function loadCrew(
  projectId: string,
): Promise<{ project: Project; inCrew: CrewMember[]; outside: CrewMember[] }> {
  const session = await requireSession();
  const found = await data().forCompany(session, async (repos) => {
    const project = await repos.projects.find(projectId);
    if (!project || project.archivedAt) return undefined;
    const all = await repos.crew.list({ withArchived: true });
    return {
      project,
      inCrew: all.filter((p) => p.archivedAt === null),
      outside: all.filter((p) => p.archivedAt !== null),
    };
  });
  if (!found) notFound();
  return found;
}

/** A person who is in the crew, to edit. Removed or from another company: not found. */
export async function loadMember(
  projectId: string,
  memberId: string,
): Promise<{ project: Project; member: CrewMember }> {
  const session = await requireSession();
  const found = await data().forCompany(session, async (repos) => {
    const project = await repos.projects.find(projectId);
    if (!project || project.archivedAt) return undefined;
    const member = await repos.crew.find(memberId);
    return member && member.archivedAt === null ? { project, member } : undefined;
  });
  if (!found) notFound();
  return found;
}
