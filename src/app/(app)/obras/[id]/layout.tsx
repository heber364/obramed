import type { ReactNode } from 'react';
import { ProjectBar } from './project-bar';
import { loadProjectBar } from './find-project';

// The project screens, the bottom bar and, over them, the Post sheet.
//
// The bar lives here, not in each screen (issue 128): Next does not unmount the
// layout when switching tabs, so it does not vanish or flicker on each tap. That is why
// "read-only" is read once per visit to the project; the actions that change the
// plan call revalidatePath('/obras', 'layout') so it does not go stale.
//
// The sheet is an intercepted route in the @folha slot (issue 117): tapping
// Post or Edit opens the sheet on the current screen; opened directly, the same route
// shows the own page.

export default async function ProjectLayout({
  children,
  folha: sheet,
  params,
}: {
  children: ReactNode;
  folha: ReactNode;
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const bar = await loadProjectBar(id);
  return (
    <>
      {children}
      {bar && <ProjectBar projectId={bar.projectId} readOnly={bar.readOnly} />}
      {sheet}
    </>
  );
}
