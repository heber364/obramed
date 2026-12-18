import Link from 'next/link';
import { IconeVoltar } from '@/app/icones';
import { hojeEmSaoPaulo } from '@/lib/datas';
import { BarraDaObra } from '../barra-da-obra';
import { carregarFotos } from './carregar';
import { FotosDaObra } from './fotos-da-obra';

export default async function Fotos({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { obra, fotos, plano } = await carregarFotos(id);

  return (
    <main>
      <header className="cabecalho-tela cabecalho-tela--com-acao">
        <Link className="botao-icone" href={`/obras/${obra.id}`} aria-label="Voltar para o início da obra">
          <IconeVoltar />
        </Link>
        <div className="cabecalho-tela__texto">
          <h1>Fotos</h1>
          <p className="cabecalho-tela__sub">{obra.nome}</p>
        </div>
      </header>

      <FotosDaObra
        obraId={obra.id}
        hoje={hojeEmSaoPaulo()}
        fotos={fotos}
        plano={{
          limiteDeFotos: plano.limiteDeFotos,
          testeUsado: plano.testeUsado,
          podeAssinar: plano.podeAssinar,
        }}
      />

      <BarraDaObra obraId={obra.id} atual="inicio" />
    </main>
  );
}
