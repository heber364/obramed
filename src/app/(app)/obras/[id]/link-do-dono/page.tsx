import Link from 'next/link';
import { exigirSessao } from '@/auth/exigir-sessao';
import { IconeVoltar } from '@/app/icones';
import { linkVenceu } from '@/dominio/regras/link-do-dono';
import { dados } from '@/infra/dados';
import { notFound } from 'next/navigation';
import { LinkDoDono } from './link-do-dono';

export const metadata = { title: 'Link do dono da obra · OBRAMED' };

export default async function TelaDoLinkDoDono({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const sessao = await exigirSessao();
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
        <Link className="botao-icone" href={`/obras/${obra.id}`} aria-label="Voltar para o início">
          <IconeVoltar />
        </Link>
        <div className="cabecalho-tela__texto">
          <h1>Link do dono da obra</h1>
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
