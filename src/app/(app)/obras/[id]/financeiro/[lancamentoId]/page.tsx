import Link from 'next/link';
import { FaixaSoConsulta, LinkDeEditar, obraEstaSoConsulta } from '@/app/planos/so-consulta';
import { IconeOk, IconeVoltar } from '@/app/icones';
import { rotuloDaCategoria } from '@/dominio/regras/lancamentos';
import { formatarData, mesDe } from '@/lib/datas';
import { formatarReais } from '@/lib/dinheiro';
import { IconeDaCategoria } from '../../icone-da-categoria';
import { carregarLancamento } from '../carregar';
import { nomeDoTipo, quemEQuando, resumoDoLancamento } from '../textos';
import { ExcluirLancamento } from './excluir-lancamento';

// Detalhe do lançamento (issue #12). O comprovante entra depois da feature 3.

export default async function DetalheDoLancamento({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; lancamentoId: string }>;
  searchParams: Promise<{ salvo?: string }>;
}) {
  const { id, lancamentoId } = await params;
  const { obra, lancamento: l } = await carregarLancamento(id, lancamentoId);
  const { salvo } = await searchParams;
  const soConsulta = await obraEstaSoConsulta(obra.id);
  const categoria = rotuloDaCategoria(l.tipo, l.categoria);
  const tipo = nomeDoTipo(l);

  return (
    <main>
      <header className="cabecalho-tela cabecalho-tela--com-acao">
        <Link
          className="botao-icone"
          href={`/obras/${obra.id}/financeiro?mes=${mesDe(l.data)}`}
          aria-label="Voltar para os lançamentos"
        >
          <IconeVoltar />
        </Link>
        <div className="cabecalho-tela__texto">
          <h1>{tipo}</h1>
          <p className="cabecalho-tela__sub cabecalho-tela__titulo-curto">{obra.nome}</p>
        </div>
      </header>
      {soConsulta && <FaixaSoConsulta />}

      <div className="pilha">
        {salvo === '1' && (
          <div className="aviso aviso--sucesso" role="status">
            <IconeOk />
            <p>Alteração salva.</p>
          </div>
        )}

        <div className="pilha pilha--estreita">
          <p className={`valor-saida${l.tipo === 'receita' ? ' valor-saida--entrada' : ''}`}>
            <span aria-hidden="true">{l.tipo === 'receita' ? '+' : '−'}</span>
            <span className="so-leitor">{tipo} de </span>
            <span className="card__cifrao">R$</span>
            {formatarReais(l.valorCentavos)}
          </p>
          <p className="chip-escolhido">
            <IconeDaCategoria categoria={l.categoria} />
            <span>{categoria}</span>
          </p>
        </div>

        <dl className="dados">
          <div>
            <dt>Data</dt>
            <dd>{formatarData(l.data)}</dd>
          </div>
          <div>
            <dt>Descrição</dt>
            <dd>{l.descricao ?? 'Sem descrição'}</dd>
          </div>
          <div>
            <dt>Lançado por</dt>
            <dd>{quemEQuando(l.criadoPorNome, l.criadoEm)}</dd>
          </div>
          <div>
            <dt>Última alteração</dt>
            <dd>{l.alteradoEm ? quemEQuando(l.alteradoPorNome, l.alteradoEm) : 'Nenhuma'}</dd>
          </div>
        </dl>

        <LinkDeEditar
          soConsulta={soConsulta}
          className="botao botao--secundario"
          href={`/obras/${obra.id}/financeiro/${l.id}/editar`}
        >
          Editar
        </LinkDeEditar>

        {!soConsulta && (
          <section className="zona-perigo" aria-labelledby="excluir-titulo">
            <h2 id="excluir-titulo">Excluir {tipo.toLowerCase()}</h2>
            <p>O saldo e o total gasto mudam na hora. Fica registrado quem excluiu e quando.</p>
            <ExcluirLancamento id={l.id} tipo={l.tipo} resumo={resumoDoLancamento(l)} />
          </section>
        )}
      </div>
    </main>
  );
}
