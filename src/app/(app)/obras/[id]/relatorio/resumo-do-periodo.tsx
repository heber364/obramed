'use client';

import { useEffect, useState } from 'react';
import { IconeErro } from '@/app/icones';
import { ConviteDoPro } from '@/app/planos/convite-do-pro';
import { SeloPro } from '@/app/planos/selo-pro';
import type { ResumoDasDespesas } from '@/dominio/regras/relatorio';
import { formatarReais } from '@/lib/dinheiro';
import { lancamentosDoResumo, nomeDaLinhaDeEtapa, percentualDoResumo } from './textos-do-resumo';

// Card "Despesas de [mês]" com as abas Por categoria e Por etapa (issue 105,
// E-relatorio-cat, E-relatorio-etapa, E-relatorio-gratis e E-estados). Lê da
// rota ./resumo a cada troca de período. A aba Por etapa é do Pro: no Grátis
// ela tem o selo PRO e abre o convite, e o servidor nem manda a soma.

export interface PlanoDoResumo {
  pro: boolean;
  testeUsado: boolean;
  podeAssinar: boolean;
}

type Resultado = { tipo: 'erro' } | { tipo: 'pronto'; resumo: ResumoDasDespesas };
type Estado = { tipo: 'carregando' } | Resultado;

interface Linha {
  chave: string;
  nome: string;
  quantidade: number;
  totalCentavos: number;
  decimosDePercentual: number;
  semEtapa?: boolean;
}

export function ResumoDoPeriodo({
  obraId,
  busca,
  titulo,
  plano,
}: {
  obraId: string;
  /** A busca do período ("periodo=mes"), ou null enquanto as datas não estão completas. */
  busca: string | null;
  /** "Despesas de dezembro". */
  titulo: string;
  plano: PlanoDoResumo;
}) {
  // O resultado guarda de qual pedido veio: outro período (ou "Tentar de novo")
  // volta a "carregando" até a resposta nova chegar.
  const [lido, setLido] = useState<{ pedido: string; resultado: Resultado }>();
  const [aba, setAba] = useState<'categoria' | 'etapa'>('categoria');
  const [convite, setConvite] = useState(false);
  const [tentativa, setTentativa] = useState(0);
  const pedido = busca === null ? null : `${busca}#${tentativa}`;

  useEffect(() => {
    if (busca === null || pedido === null) return;
    const parar = new AbortController();
    fetch(`/obras/${obraId}/relatorio/resumo?${busca}`, { cache: 'no-store', signal: parar.signal })
      .then(async (resposta) => {
        if (!resposta.ok) throw new Error('resumo');
        const resumo = (await resposta.json()) as ResumoDasDespesas;
        setLido({ pedido, resultado: { tipo: 'pronto', resumo } });
      })
      .catch(() => {
        if (!parar.signal.aborted) setLido({ pedido, resultado: { tipo: 'erro' } });
      });
    return () => parar.abort();
  }, [obraId, busca, pedido]);

  const estado: Estado = lido && lido.pedido === pedido ? lido.resultado : { tipo: 'carregando' };

  if (busca === null) return null;

  const resumo = estado.tipo === 'pronto' ? estado.resumo : undefined;
  const mostraEtapa = aba === 'etapa' && plano.pro;
  const linhas: Linha[] = !resumo
    ? []
    : mostraEtapa
      ? (resumo.porEtapa ?? []).map((l) => ({
          chave: l.etapaId ?? 'sem-etapa',
          nome: nomeDaLinhaDeEtapa(l),
          quantidade: l.quantidade,
          totalCentavos: l.totalCentavos,
          decimosDePercentual: l.decimosDePercentual,
          semEtapa: l.etapaId === null,
        }))
      : resumo.porCategoria.map((l) => ({
          chave: l.valor,
          nome: l.rotulo,
          quantidade: l.quantidade,
          totalCentavos: l.totalCentavos,
          decimosDePercentual: l.decimosDePercentual,
        }));

  function tocarNaAba(qual: 'categoria' | 'etapa') {
    if (qual === 'etapa' && !plano.pro) return setConvite(true);
    setAba(qual);
  }

  return (
    <section
      className="card resumo-do-periodo"
      aria-label="Resumo do período"
      aria-busy={estado.tipo === 'carregando'}
    >
      <div className="resumo-do-periodo__topo">
        <h2 className="resumo-do-periodo__titulo">{titulo}</h2>
        {resumo && <b className="resumo-do-periodo__total">R$ {formatarReais(resumo.totalCentavos)}</b>}
      </div>

      <div className="abas" role="tablist" aria-label="Resumo das despesas">
        <button
          type="button"
          role="tab"
          id="aba-por-categoria"
          className="abas__aba"
          aria-selected={!mostraEtapa}
          aria-controls="painel-do-resumo"
          onClick={() => tocarNaAba('categoria')}
        >
          Por categoria
        </button>
        <button
          type="button"
          role="tab"
          id="aba-por-etapa"
          className="abas__aba"
          aria-selected={mostraEtapa}
          aria-controls={plano.pro ? 'painel-do-resumo' : undefined}
          aria-haspopup={plano.pro ? undefined : 'dialog'}
          onClick={() => tocarNaAba('etapa')}
        >
          Por etapa
          {!plano.pro && <SeloPro />}
        </button>
      </div>

      <div
        id="painel-do-resumo"
        role="tabpanel"
        aria-labelledby={mostraEtapa ? 'aba-por-etapa' : 'aba-por-categoria'}
      >
        {estado.tipo === 'carregando' && (
          <ul className="resumo-do-periodo__lista" aria-hidden="true">
            {[0, 1, 2].map((i) => (
              <li key={i} className="esqueleto resumo-do-periodo__esqueleto" />
            ))}
          </ul>
        )}
        {estado.tipo === 'erro' && (
          <div className="pilha pilha--estreita" role="alert">
            <div className="aviso aviso--erro">
              <IconeErro />
              <p>
                Não deu para carregar o resumo.
                <br />
                Confira a internet e tente de novo.
              </p>
            </div>
            <button
              type="button"
              className="botao botao--secundario"
              onClick={() => setTentativa((t) => t + 1)}
            >
              Tentar de novo
            </button>
          </div>
        )}
        {resumo && resumo.quantidade === 0 && (
          <p className="resumo-do-periodo__vazio">Nenhuma despesa neste período.</p>
        )}
        {resumo && resumo.quantidade > 0 && (
          <ul className="resumo-do-periodo__lista">
            {linhas.map((l) => (
              <li
                key={l.chave}
                className={`linha-do-resumo${l.semEtapa ? ' linha-do-resumo--sem-etapa' : ''}${
                  l.quantidade === 0 ? ' linha-do-resumo--zerada' : ''
                }`}
              >
                <div className="linha-do-resumo__texto">
                  <span>
                    <b>{l.nome}</b>{' '}
                    <span className="linha-do-resumo__detalhe">· {lancamentosDoResumo(l.quantidade)}</span>
                  </span>
                  <span className="linha-do-resumo__valor">
                    R$ {formatarReais(l.totalCentavos)}{' '}
                    <span className="linha-do-resumo__detalhe">
                      {percentualDoResumo(l.decimosDePercentual)}
                    </span>
                  </span>
                </div>
                <div className="linha-do-resumo__barra" aria-hidden="true">
                  <div
                    className="linha-do-resumo__parte"
                    style={{ width: `${l.decimosDePercentual / 10}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {convite && (
        <ConviteDoPro
          motivo="despesa-por-etapa"
          testeUsado={plano.testeUsado}
          podeAssinar={plano.podeAssinar}
          onFechar={() => setConvite(false)}
        />
      )}
    </section>
  );
}
