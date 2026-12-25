import Link from 'next/link';
import { requireSession } from '@/auth/require-session';
import { IconeVoltar } from '@/app/icons';
import { linkExpired } from '@/domain/rules/owner-link';
import { data } from '@/infra/data';
import { notFound } from 'next/navigation';
import { ownerLink as T } from '@/i18n/pt-BR/owner-link';
import { OwnerLink } from './owner-link';

export const metadata = { title: T.metaTitle };

export default async function OwnerLinkScreen({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await requireSession();
  const found = await data().forCompany(session, async (repos) => {
    const project = await repos.projects.find(id);
    if (!project || project.archivedAt) return undefined;
    return { project, link: await repos.ownerLinks.current(project.id) };
  });
  if (!found) notFound();
  const { project, link } = found;

  return (
    <main>
      <header className="cabecalho-tela cabecalho-tela--com-acao">
        <Link className="botao-icone" href={`/obras/${project.id}`} aria-label={T.backHome}>
          <IconeVoltar />
        </Link>
        <div className="cabecalho-tela__texto">
          <h1>{T.title}</h1>
          <p className="cabecalho-tela__sub">{project.name}</p>
        </div>
      </header>

      <OwnerLink
        projectId={project.id}
        projectName={project.name}
        current={
          link && {
            validUntil: link.validUntil.toISOString(),
            createdAt: link.createdAt.toISOString(),
            createdByName: link.createdByName,
            expired: linkExpired(link),
          }
        }
      />
    </main>
  );
}
