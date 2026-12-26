import { loadMember } from '../load';
import { MemberForm } from '../person-form';
import { readOrigin } from '../crew-helpers';

export default async function EditMember({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; pessoaId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id, pessoaId: memberId } = await params;
  const { project, member } = await loadMember(id, memberId);
  return (
    <MemberForm
      projectId={project.id}
      projectName={project.name}
      from={readOrigin((await searchParams).de)}
      member={{ id: member.id, name: member.name, jobTitle: member.jobTitle }}
    />
  );
}
