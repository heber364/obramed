import Link from 'next/link';
import { FaixaSoConsulta, obraEstaSoConsulta } from '@/app/plans/read-only';
import { IconeAvancar, IconeOk, IconeRelatorio, IconeVoltar } from '@/app/icons';
import type { Lancamento } from '@/domain/entities';
import { rotuloDaCategoria } from '@/domain/rules/entries';
import {
  deslocarMes,
  ehMesValido,
  hojeEmSaoPaulo,
  mesDe,
  nomeDoMes,
  nomeDoMesMinusculo,
  rotuloDoDia,
} from '@/lib/dates';
import { formatarReais } from '@/lib/money';
import { AvisoDeLancado } from './entry-saved-notice';
import { carregarDinheiro, lerFiltro, textoDoFiltro, type Filtro } from './load';
import { money as T } from '@/i18n/pt-BR/money';
import { CHIPS } from './chips';
import { textoDoLancado, valorComSinal } from './entry-format';

// Lista do mês (Financeiro), especificação na issue #12. Os chips e as setas
// do mês são links (mudam a URL), então o chip escolhido usa aria-current, e
// não aria-pressed, que só vale para botão.

function rotuloDoFiltro(f: Filtro): string {
  return CHIPS.find((c) => textoDoFiltro(c.filtro) === textoDoFiltro(f))?.rotulo ?? '';
}

function agruparPorDia(lancamentos: Lancamento[]): [string, Lancamento[]][] {
  const grupos = new Map<string, Lancamento[]>();
  for (const l of lancamentos) grupos.set(l.data, [...(grupos.get(l.data) ?? []), l]);
  return [...grupos.entries()];
}

export default async function Financeiro({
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

  const base = `/obras/${obra.id}/financeiro`;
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
          <h1>{T.list.title}</h1>
          <p className="cabecalho-tela__sub cabecalho-tela__titulo-curto">{obra.nome}</p>
        </div>
        <Link className="botao-icone" href={`/obras/${obra.id}/relatorio`} aria-label={T.list.reportAria}>
          <IconeRelatorio />
        </Link>
      </header>
      {soConsulta && <FaixaSoConsulta />}

      <div className="pilha">
        {tela.lancado && (
          <AvisoDeLancado
            id={tela.lancado.id}
            texto={textoDoLancado(tela.lancado)}
            urlSemAviso={url(mes, filtro)}
          />
        )}
        {(busca.excluido === '1' || busca.desfeito === '1') && (
          <div className="aviso aviso--sucesso" role="status">
            <IconeOk />
            <p>{busca.desfeito === '1' ? T.list.undone : T.list.deleted}</p>
          </div>
        )}

        <nav className="seletor-mes" aria-label={T.list.month}>
          <Link
            className="seletor-mes__seta"
            href={url(deslocarMes(mes, -1), filtro)}
            aria-label={T.list.previousMonth}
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
              aria-label={T.list.nextMonth}
            >
              <IconeAvancar />
            </Link>
          ) : (
            <span
              className="seletor-mes__seta"
              role="link"
              aria-disabled="true"
              aria-label={T.list.nextMonth}
            >
              <IconeAvancar />
            </span>
          )}
        </nav>

        <section className="totais-mes" aria-label={T.list.monthTotals}>
          <div className="totais-mes__item">
            <p className="card__rotulo">{T.list.entered}</p>
            <p className="totais-mes__numero lancamento__valor--entrada">
              {T.signedAmount(true, formatarReais(resumo.entrouCentavos))}
            </p>
          </div>
          <div className="totais-mes__item">
            <p className="card__rotulo">{T.list.left}</p>
            <p className="totais-mes__numero">{T.signedAmount(false, formatarReais(resumo.saiuCentavos))}</p>
          </div>
          <div className="totais-mes__item totais-mes__item--saldo">
            <p className="card__rotulo">{T.list.balance}</p>
            <p
              className="totais-mes__numero"
              aria-label={T.list.balanceAria(saldoNegativo, formatarReais(resumo.saldoCentavos))}
            >
              {T.list.balanceText(saldoNegativo, formatarReais(resumo.saldoCentavos))}
            </p>
          </div>
        </section>

        <div className="chips" role="group" aria-label={T.list.filterByCategory}>
          <Link className="chips__chip" href={url(mes)} aria-current={!filtro ? 'true' : undefined}>
            {!filtro && <IconeOk />}
            {T.list.all}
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
            {T.list.filterSummary(
              rotuloDoFiltro(filtro),
              nomeMes,
              formatarReais(tela.totalDoFiltroCentavos),
              lancamentos.length,
            )}
          </p>
        )}

        {lancamentos.length === 0 ? (
          filtro ? (
            <div className="vazio">
              <p className="vazio__titulo">{T.list.nothingIn(rotuloDoFiltro(filtro))}</p>
              <Link className="botao botao--secundario" href={url(mes)}>
                {T.list.seeAll}
              </Link>
            </div>
          ) : (
            <div className="vazio">
              <p className="vazio__titulo">{T.list.nothingLogged(nomeMes)}</p>
              <p>{T.list.emptyHint}</p>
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
                    <Link
                      className="lancamento lancamento--link"
                      href={`/obras/${obra.id}/financeiro/${l.id}`}
                    >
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
      </div>
    </main>
  );
}
