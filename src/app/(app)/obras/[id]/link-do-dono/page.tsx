import Link from 'next/link';
import { requireSession } from '@/auth/require-session';
import { IconeVoltar } from '@/app/icons';
import { linkExpired } from '@/domain/rules/owner-link';
import { dados } from '@/infra/data';
import { notFound } from 'next/navigation';
import { ownerLink as T } from '@/i18n/pt-BR/owner-link';
import { LinkDoDono } from './owner-link';

export const metadata = { title: T.metaTitle };

export default async function TelaDoLinkDoDono({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const sessao = await requireSession();
  const achado = await dados().forCompany(sessao, async (repos) => {
    const obra = await repos.projects.find(id);
    if (!obra || obra.archivedAt) return undefined;
    return { obra, link: await repos.ownerLinks.current(obra.id) };
  });
  if (!achado) notFound();
  const { obra, link } = achado;

  return (
    <main>
      <header className="cabecalho-tela cabecalho-tela--com-acao">
        <Link className="botao-icone" href={`/obras/${obra.id}`} aria-label={T.backHome}>
          <IconeVoltar />
        </Link>
        <div className="cabecalho-tela__texto">
          <h1>{T.title}</h1>
          <p className="cabecalho-tela__sub">{obra.name}</p>
        </div>
      </header>

      <LinkDoDono
        obraId={obra.id}
        nomeDaObra={obra.name}
        atual={
          link && {
            valeAte: link.validUntil.toISOString(),
            criadoEm: link.createdAt.toISOString(),
            criadoPorNome: link.createdByName,
            vencido: linkExpired(link),
          }
        }
      />
    </main>
  );
}
