import Link from 'next/link';
import { IconeEditar, IconeInfo, IconeMais, IconeVoltar } from '@/app/icons';
import { BotaoDoPro } from '@/app/plans/pro-button';
import { progress as T } from '@/i18n/pt-BR/progress';
import { carregarAvanco } from '../load';
import { EditorDeEtapas } from './stage-editor';

// Editar etapas (issue #16): nome, ordem e peso. "Criar do zero" também abre
// esta tela, com uma linha vazia. No Grátis (#75) a tela só mostra o modelo
// padrão: criar etapas e mudar pesos levam ao convite do Pro.

export default async function EditarEtapas({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { obra, etapas, plano } = await carregarAvanco(id, undefined, undefined);

  return (
    <main>
      <header className="cabecalho-tela cabecalho-tela--com-acao">
        <Link className="botao-icone" href={`/obras/${obra.id}/avanco`} aria-label={T.backToProgress}>
          <IconeVoltar />
        </Link>
        <div className="cabecalho-tela__texto">
          <h1>{T.stages.title}</h1>
          <p className="cabecalho-tela__sub cabecalho-tela__titulo-curto">{obra.nome}</p>
        </div>
      </header>

      {plano.plano === 'pro' ? (
        <EditorDeEtapas
          obraId={obra.id}
          etapas={etapas.map((e) => ({
            id: e.id,
            nome: e.nome,
            peso: e.peso,
            percentualConcluido: e.percentualConcluido,
          }))}
        />
      ) : (
        <div className="pilha">
          <div className="aviso" role="status">
            <IconeInfo />
            <div>
              <p className="aviso__titulo">{T.stages.defaultTemplate}</p>
              <p>{T.stages.defaultTemplateHint}</p>
            </div>
          </div>
          <ul className="etapas">
            {etapas.map((e) => (
              <li key={e.id} className="etapas__item">
                <span className="etapas__linha">
                  <span className="etapas__nome">{e.nome}</span>
                  <span className="etapas__peso">{T.weight(e.peso)}</span>
                </span>
              </li>
            ))}
          </ul>
          <div className="botoes-do-pro">
            <BotaoDoPro
              motivo="etapas"
              rotulo={T.stages.newStage}
              icone={<IconeMais />}
              testeUsado={plano.testeUsado}
              podeAssinar={plano.podeAssinar}
            />
            <BotaoDoPro
              motivo="pesos"
              rotulo={T.stages.weights}
              icone={<IconeEditar />}
              testeUsado={plano.testeUsado}
              podeAssinar={plano.podeAssinar}
            />
          </div>
        </div>
      )}
    </main>
  );
}
