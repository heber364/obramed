import Link from 'next/link';
import { IconeVoltar } from '@/app/icons';
import { photos as T } from '@/i18n/pt-BR/photos';
import { todayInSaoPaulo } from '@/lib/dates';
import { FaixaSoConsulta } from '@/app/plans/read-only';
import { carregarFotos } from './load';
import { FotosDaObra } from './project-photos';

export default async function Fotos({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { obra, fotos, plano } = await carregarFotos(id);

  return (
    <main>
      <header className="cabecalho-tela cabecalho-tela--com-acao">
        <Link className="botao-icone" href={`/obras/${obra.id}`} aria-label={T.backToProject}>
          <IconeVoltar />
        </Link>
        <div className="cabecalho-tela__texto">
          <h1>{T.title}</h1>
          <p className="cabecalho-tela__sub">{obra.name}</p>
        </div>
      </header>
      {plano.soConsulta && <FaixaSoConsulta />}

      <FotosDaObra obraId={obra.id} hoje={todayInSaoPaulo()} fotos={fotos} plano={plano} />
    </main>
  );
}
