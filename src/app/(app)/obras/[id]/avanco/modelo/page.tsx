import { exigirObraEditavel } from '@/app/planos/so-consulta';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { IconeVoltar } from '@/app/icones';
import { MODELO_CASA_TERREA, somaDosPesos } from '@/dominio/regras/etapas';
import { carregarAvanco } from '../carregar';
import { UsarModelo } from './usar-modelo';

// Prévia do modelo de casa térrea (issue #16). "Usar estas etapas" cria as 12
// etapas com 0% e volta para o avanço.

export default async function ModeloDeCasaTerrea({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { obra, etapas } = await carregarAvanco(id, undefined, undefined);
  // Obra só para consulta no Grátis (#75): esta tela só serve para mudar.
  await exigirObraEditavel(obra.id);
  const base = `/obras/${obra.id}/avanco`;
  // Obra que já tem etapas não usa o modelo de novo.
  if (etapas.length > 0) redirect(base);

  return (
    <main>
      <header className="cabecalho-tela cabecalho-tela--com-acao">
        <Link className="botao-icone" href={base} aria-label="Voltar para o avanço">
          <IconeVoltar />
        </Link>
        <div className="cabecalho-tela__texto">
          <h1>Casa térrea</h1>
          <p className="cabecalho-tela__sub cabecalho-tela__titulo-curto">{obra.nome}</p>
        </div>
      </header>

      <div className="pilha">
        <p>
          {MODELO_CASA_TERREA.length} etapas com pesos que somam {somaDosPesos(MODELO_CASA_TERREA)}%. Todas
          começam em 0%, e dá para mudar nomes, ordem e pesos depois.
        </p>
        <ol className="etapas etapas--previa">
          {MODELO_CASA_TERREA.map((e) => (
            <li key={e.nome} className="etapas__linha etapas__item--previa">
              <span className="etapas__nome">{e.nome}</span>
              <span className="etapas__peso">peso {e.peso}%</span>
            </li>
          ))}
        </ol>
        <UsarModelo obraId={obra.id} />
      </div>
    </main>
  );
}
