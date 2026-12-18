import Link from 'next/link';
import { FaixaSoConsulta, LinkDeEditar, obraEstaSoConsulta } from '@/app/planos/so-consulta';
import { IconeAvancar, IconeMais, IconeOk, IconeRelatorio, IconeVoltar } from '@/app/icones';
import type { Lancamento } from '@/dominio/entidades';
import { CATEGORIAS, rotuloDaCategoria } from '@/dominio/regras/lancamentos';
import {
  deslocarMes,
  ehMesValido,
  hojeEmSaoPaulo,
  mesDe,
  nomeDoMes,
  nomeDoMesMinusculo,
  rotuloDoDia,
} from '@/lib/datas';
import { formatarReais } from '@/lib/dinheiro';
import { BarraDaObra } from '../barra-da-obra';
import { AvisoDeLancado } from './aviso-de-lancado';
import { carregarDinheiro, lerFiltro, textoDoFiltro, type Filtro } from './carregar';
import { valorComSinal } from './textos';

// Lista do mês (Dinheiro), especificação na issue #12. Os chips e as setas
// do mês são links (mudam a URL), então o chip escolhido usa aria-current, e
// não aria-pressed, que só vale para botão.

const CHIPS: { filtro: Filtro; rotulo: string }[] = [
  ...CATEGORIAS.despesa.map((c) => ({
    filtro: { tipo: 'despesa' as const, categoria: c.valor },
    rotulo: c.valor === 'outros' ? 'Outras despesas' : c.rotulo,
  })),
  ...CATEGORIAS.receita.map((c) => ({
    filtro: { tipo: 'receita' as const, categoria: c.valor },
    rotulo: c.valor === 'outros' ? 'Outras receitas' : c.rotulo,
  })),
];

function rotuloDoFiltro(f: Filtro): string {
  return CHIPS.find((c) => textoDoFiltro(c.filtro) === textoDoFiltro(f))?.rotulo ?? '';
}

function agruparPorDia(lancamentos: Lancamento[]): [string, Lancamento[]][] {
  const grupos = new Map<string, Lancamento[]>();
  for (const l of lancamentos) grupos.set(l.data, [...(grupos.get(l.data) ?? []), l]);
  return [...grupos.entries()];
}

export default async function Dinheiro({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    mes?: string;
    categoria?: string;
    lancado?: string;
    excluido?: string;
    desfeito?: string;
  }>;
}) {
  const { id } = await params;
  const busca = await searchParams;
  const hoje = hojeEmSaoPaulo();
  const mesAtual = mesDe(hoje);
  const mes = busca.mes && ehMesValido(busca.mes) && busca.mes <= mesAtual ? busca.mes : mesAtual;
  const filtro = lerFiltro(busca.categoria);
  const tela = await carregarDinheiro(id, mes, filtro, busca.lancado);
  const soConsulta = await obraEstaSoConsulta(id);
  const { obra, resumo, lancamentos } = tela;

  const base = `/obras/${obra.id}/dinheiro`;
  const url = (m: string, f?: Filtro) => {
    const p = new URLSearchParams({ mes: m });
    if (f) p.set('categoria', textoDoFiltro(f));
    return `${base}?${p}`;
  };
  const saldoNegativo = resumo.saldoCentavos < 0;
  const nomeMes = nomeDoMesMinusculo(mes);

  return (
    <main>
      <header className="cabecalho-tela cabecalho-tela--com-acao">
        <div className="cabecalho-tela__texto">
          <h1>Dinheiro</h1>
          <p className="cabecalho-tela__sub cabecalho-tela__titulo-curto">{obra.nome}</p>
        </div>
        <Link className="botao-icone" href={`/obras/${obra.id}/relatorio`} aria-label="Relatório em PDF">
          <IconeRelatorio />
        </Link>
      </header>
      {soConsulta && <FaixaSoConsulta />}

      <div className="pilha">
        {tela.lancado && (
          <AvisoDeLancado
            id={tela.lancado.id}
            texto={`${tela.lancado.tipo === 'receita' ? 'Receita' : 'Despesa'} de R$ ${formatarReais(
              tela.lancado.valorCentavos,
            )} lançada.`}
            urlSemAviso={url(mes, filtro)}
          />
        )}
        {(busca.excluido === '1' || busca.desfeito === '1') && (
          <div className="aviso aviso--sucesso" role="status">
            <IconeOk />
            <p>{busca.desfeito === '1' ? 'Lançamento desfeito.' : 'Lançamento excluído.'}</p>
          </div>
        )}

        <nav className="seletor-mes" aria-label="Mês">
          <Link
            className="seletor-mes__seta"
            href={url(deslocarMes(mes, -1), filtro)}
            aria-label="Mês anterior"
          >
            <IconeVoltar />
          </Link>
          <p className="seletor-mes__nome" aria-live="polite">
            {nomeDoMes(mes)}
          </p>
          {mes < mesAtual ? (
            <Link
              className="seletor-mes__seta"
              href={url(deslocarMes(mes, 1), filtro)}
              aria-label="Próximo mês"
            >
              <IconeAvancar />
            </Link>
          ) : (
            <span className="seletor-mes__seta" role="link" aria-disabled="true" aria-label="Próximo mês">
              <IconeAvancar />
            </span>
          )}
        </nav>

        <section className="totais-mes" aria-label="Totais do mês">
          <div className="totais-mes__item">
            <p className="card__rotulo">Entrou</p>
            <p className="totais-mes__numero lancamento__valor--entrada">
              +R$ {formatarReais(resumo.entrouCentavos)}
            </p>
          </div>
          <div className="totais-mes__item">
            <p className="card__rotulo">Saiu</p>
            <p className="totais-mes__numero">−R$ {formatarReais(resumo.saiuCentavos)}</p>
          </div>
          <div className="totais-mes__item totais-mes__item--saldo">
            <p className="card__rotulo">Saldo</p>
            <p
              className="totais-mes__numero"
              aria-label={`${saldoNegativo ? 'menos ' : ''}R$ ${formatarReais(resumo.saldoCentavos)}`}
            >
              {saldoNegativo && '−'}R$ {formatarReais(resumo.saldoCentavos)}
            </p>
          </div>
        </section>

        <div className="chips" role="group" aria-label="Filtrar por categoria">
          <Link className="chips__chip" href={url(mes)} aria-current={!filtro ? 'true' : undefined}>
            {!filtro && <IconeOk />}
            Todas
          </Link>
          {CHIPS.map((c) => {
            const ativo = filtro !== undefined && textoDoFiltro(filtro) === textoDoFiltro(c.filtro);
            return (
              <Link
                key={textoDoFiltro(c.filtro)}
                className="chips__chip"
                href={url(mes, c.filtro)}
                aria-current={ativo ? 'true' : undefined}
              >
                {ativo && <IconeOk />}
                {c.rotulo}
              </Link>
            );
          })}
        </div>

        {filtro && lancamentos.length > 0 && (
          <p className="resumo-filtro">
            {rotuloDoFiltro(filtro)} em {nomeMes}: R$ {formatarReais(tela.totalDoFiltroCentavos)} em{' '}
            {lancamentos.length === 1 ? '1 lançamento' : `${lancamentos.length} lançamentos`}
          </p>
        )}

        {lancamentos.length === 0 ? (
          filtro ? (
            <div className="vazio">
              <p className="vazio__titulo">Nada em {rotuloDoFiltro(filtro)} neste mês.</p>
              <Link className="botao botao--secundario" href={url(mes)}>
                Ver todas
              </Link>
            </div>
          ) : (
            <div className="vazio">
              <p className="vazio__titulo">Nada lançado em {nomeMes}</p>
              <p>Toque em Lançar para registrar a primeira despesa ou receita do mês. Leva três toques.</p>
            </div>
          )
        ) : (
          agruparPorDia(lancamentos).map(([dia, doDia]) => (
            <section key={dia} className="grupo-dia" aria-labelledby={`dia-${dia}`}>
              <h2 id={`dia-${dia}`} className="grupo-dia__titulo">
                {rotuloDoDia(dia, hoje)}
              </h2>
              <ul className="lista lista--colada">
                {doDia.map((l) => (
                  <li key={l.id}>
                    <Link className="lancamento lancamento--link" href={`/obras/${obra.id}/dinheiro/${l.id}`}>
                      <div className="lancamento__texto">
                        <p className="lancamento__titulo">{rotuloDaCategoria(l.tipo, l.categoria)}</p>
                        <p className="lancamento__sub">
                          {[l.descricao, l.criadoPorNome].filter(Boolean).join(' · ')}
                        </p>
                      </div>
                      <p
                        className={`lancamento__valor lancamento__valor--${l.tipo === 'receita' ? 'entrada' : 'saida'}`}
                      >
                        {valorComSinal(l)}
                      </p>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))
        )}

        <div className="barra-acoes barra-acoes--sobre-barra-inferior">
          <LinkDeEditar soConsulta={soConsulta} className="botao" href={`/obras/${obra.id}/lancar`}>
            <IconeMais />
            Lançar
          </LinkDeEditar>
        </div>
      </div>

      <BarraDaObra obraId={obra.id} atual="dinheiro" />
    </main>
  );
}
