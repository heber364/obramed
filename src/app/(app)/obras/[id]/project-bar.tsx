'use client';

import Link from 'next/link';
import { useSelectedLayoutSegments } from 'next/navigation';
import { IconeAvanco, IconeDiario, IconeDinheiro, IconeInicio, IconeMais } from '@/app/icons';
import { projects } from '@/i18n/pt-BR/projects';
import { HideWithKeyboard } from './hide-with-keyboard';
import { projectScreen, type ProjectScreen } from './project-screen';

const T = projects.bar;

// Floating bar of the project screens (canvas page 16): set away from the
// edges, corners of --raio-flutuante and the yellow Post in the center, where the
// thumb reaches with one hand. Goes away with the keyboard open.
//
// It lives in the project layout (issue 128), not in each screen: Next does not
// unmount the layout when switching tabs, so the bar stays still and only the middle of the
// screen changes. The marked tab comes from the address.

export type { ProjectScreen as TelaDaObra };

export function ProjectBar({ projectId, readOnly }: { projectId: string; readOnly: boolean }) {
  const current = projectScreen(useSelectedLayoutSegments());
  if (!current) return null;
  return <ProjectTabs projectId={projectId} current={current} readOnly={readOnly} />;
}

export function ProjectTabs({
  projectId,
  current,
  readOnly,
}: {
  projectId: string;
  current: ProjectScreen;
  readOnly: boolean;
}) {
  const currentIf = (screen: ProjectScreen) => (current === screen ? 'page' : undefined);
  const more = (
    <span className="barra-inferior__mais" aria-hidden="true">
      <IconeMais />
    </span>
  );
  return (
    <>
      <div className="barra-inferior__esmaecer" aria-hidden="true" />
      <nav className="barra-inferior" aria-label={T.label}>
        <Link href={`/obras/${projectId}`} aria-current={currentIf('inicio')}>
          <IconeInicio />
          {T.home}
        </Link>
        <Link href={`/obras/${projectId}/financeiro`} aria-current={currentIf('financeiro')}>
          <IconeDinheiro />
          {T.finance}
        </Link>
        {readOnly ? (
          <span className="barra-inferior__lancar" aria-disabled="true" aria-label={T.entryLabel}>
            <span className="barra-inferior__vaga" aria-hidden="true" />
            {more}
            <span className="barra-inferior__rotulo">{T.entry}</span>
          </span>
        ) : (
          <Link
            className="barra-inferior__lancar"
            href={`/obras/${projectId}/lancar`}
            aria-label={T.entryLabel}
          >
            <span className="barra-inferior__vaga" aria-hidden="true" />
            {more}
            <span className="barra-inferior__rotulo">{T.entry}</span>
          </Link>
        )}
        <Link href={`/obras/${projectId}/diario`} aria-current={currentIf('diario')}>
          <IconeDiario />
          {T.diary}
        </Link>
        <Link href={`/obras/${projectId}/avanco`} aria-current={currentIf('avanco')}>
          <IconeAvanco />
          {T.progress}
        </Link>
      </nav>
      <HideWithKeyboard />
    </>
  );
}
