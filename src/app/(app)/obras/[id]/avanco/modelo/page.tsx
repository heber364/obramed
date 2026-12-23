import { exigirObraEditavel } from '@/app/plans/read-only';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { IconeVoltar } from '@/app/icons';
import { MODELO_CASA_TERREA, somaDosPesos } from '@/domain/rules/stages';
import { progress as T } from '@/i18n/pt-BR/progress';
import { carregarAvanco } from '../load';
import { UsarModelo } from './use-template';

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
        <Link className="botao-icone" href={base} aria-label={T.backToProgress}>
          <IconeVoltar />
        </Link>
        <div className="cabecalho-tela__texto">
          <h1>{T.template.title}</h1>
          <p className="cabecalho-tela__sub cabecalho-tela__titulo-curto">{obra.nome}</p>
        </div>
      </header>

      <div className="pilha">
        <p>{T.template.intro(MODELO_CASA_TERREA.length, somaDosPesos(MODELO_CASA_TERREA))}</p>
        <ol className="etapas etapas--previa">
          {MODELO_CASA_TERREA.map((e) => (
            <li key={e.nome} className="etapas__linha etapas__item--previa">
              <span className="etapas__nome">{e.nome}</span>
              <span className="etapas__peso">{T.weight(e.peso)}</span>
            </li>
          ))}
        </ol>
        <UsarModelo obraId={obra.id} />
      </div>
    </main>
  );
}
