import Link from 'next/link';
import { IconeEditar, IconeInfo, IconeMais, IconeVoltar } from '@/app/icones';
import { BotaoDoPro } from '@/app/planos/botao-do-pro';
import { carregarAvanco } from '../carregar';
import { EditorDeEtapas } from './editor-de-etapas';

// Editar etapas (issue #16): nome, ordem e peso. "Criar do zero" também abre
// esta tela, com uma linha vazia. No Grátis (#75) a tela só mostra o modelo
// padrão: criar etapas e mudar pesos levam ao convite do Pro.

export default async function EditarEtapas({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { obra, etapas, plano } = await carregarAvanco(id, undefined, undefined);

  return (
    <main>
      <header className="cabecalho-tela cabecalho-tela--com-acao">
        <Link className="botao-icone" href={`/obras/${obra.id}/avanco`} aria-label="Voltar para o avanço">
          <IconeVoltar />
        </Link>
        <div className="cabecalho-tela__texto">
          <h1>Etapas</h1>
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
              <p className="aviso__titulo">Modelo padrão de casa térrea</p>
              <p>Você atualiza o % de cada etapa normalmente, de 5 em 5 ou digitando.</p>
            </div>
          </div>
          <ul className="etapas">
            {etapas.map((e) => (
              <li key={e.id} className="etapas__item">
                <span className="etapas__linha">
                  <span className="etapas__nome">{e.nome}</span>
                  <span className="etapas__peso">peso {e.peso}%</span>
                </span>
              </li>
            ))}
          </ul>
          <div className="botoes-do-pro">
            <BotaoDoPro
              motivo="etapas"
              rotulo="Nova etapa"
              icone={<IconeMais />}
              testeUsado={plano.testeUsado}
              podeAssinar={plano.podeAssinar}
            />
            <BotaoDoPro
              motivo="pesos"
              rotulo="Pesos"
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
