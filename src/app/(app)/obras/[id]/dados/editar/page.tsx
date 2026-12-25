import { requireEditableProject } from '@/app/plans/read-only';
import { formatReais } from '@/lib/money';
import { ProjectForm } from '../../../project-form';
import { findActiveProject } from '../../find-project';

export default async function EditProject({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const project = await findActiveProject(id);
  // Read-only project on Free (#75): this screen only serves to change.
  await requireEditableProject(project.id);
  return (
    <ProjectForm
      mode="editar"
      projectId={project.id}
      initialAmounts={{
        nome: project.name,
        inicio: project.startDate ?? '',
        endereco: project.address ?? '',
        valorPrevisto: project.plannedValueCents ? formatReais(project.plannedValueCents) : '',
      }}
    />
  );
}
