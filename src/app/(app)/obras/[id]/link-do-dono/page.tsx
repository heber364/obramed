import Link from 'next/link';
import { requireSession } from '@/auth/require-session';
import { IconeVoltar } from '@/app/icons';
import { linkVenceu } from '@/domain/rules/owner-link';
import { dados } from '@/infra/data';
import { notFound } from 'next/navigation';
import { ownerLink as T } from '@/i18n/pt-BR/owner-link';
import { LinkDoDono } from './owner-link';

export const metadata = { title: T.metaTitle };

export default async function TelaDoLinkDoDono({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const sessao = await requireSession();
  const achado = await dados().naEmpresa(sessao, async (repos) => {
    const obra = await repos.obras.buscar(id);
    if (!obra || obra.arquivadaEm) return undefined;
    return { obra, link: await repos.linksDoDono.atual(obra.id) };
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
          <p className="cabecalho-tela__sub">{obra.nome}</p>
        </div>
      </header>

      <LinkDoDono
        obraId={obra.id}
        nomeDaObra={obra.nome}
        atual={
          link && {
            valeAte: link.valeAte.toISOString(),
            criadoEm: link.criadoEm.toISOString(),
            criadoPorNome: link.criadoPorNome,
            vencido: linkVenceu(link),
          }
        }
      />
    </main>
  );
}
