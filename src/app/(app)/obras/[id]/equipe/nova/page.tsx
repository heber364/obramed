import { loadCrew } from '../load';
import { MemberForm } from '../person-form';
import { crewNotice, readOrigin } from '../crew-helpers';

export default async function NewMember({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const search = await searchParams;
  const { project } = await loadCrew(id);
  const notice = crewNotice(search);
  return (
    <MemberForm
      projectId={project.id}
      projectName={project.name}
      from={readOrigin(search.de)}
      {...(notice && { notice })}
    />
  );
}
