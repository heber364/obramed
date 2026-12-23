'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { IconeEquipe, IconeErro } from '@/app/icons';
import { rotuloDoClima, textoDaEquipe } from '@/domain/rules/diary';
import { dailyLog as T } from '@/i18n/pt-BR/daily-log';
import { rotuloCurtoDoDia } from '@/lib/dates';
import { maisDias } from './actions';
import { IconeDoClima } from './weather-icon';
import type { DiaDaLinha } from './diary-helpers';

/**
 * Linha do tempo do diário, do dia mais novo para o mais antigo. Carrega mais
 * 20 dias quando o fim da lista aparece na tela; o botão faz o mesmo para quem
 * não rola (teclado, leitor de tela).
 */
export function LinhaDoTempo({
  obraId,
  hoje,
  inicio,
  proximaInicial,
}: {
  obraId: string;
  hoje: string;
  inicio: DiaDaLinha[];
  proximaInicial: string | undefined;
}) {
  const [dias, setDias] = useState(inicio);
  const [proxima, setProxima] = useState(proximaInicial);
  const [carregando, setCarregando] = useState(false);
  const [falhou, setFalhou] = useState(false);
  const fim = useRef<HTMLDivElement>(null);
  const ocupado = useRef(false);

  async function carregar() {
    if (!proxima || ocupado.current) return;
    ocupado.current = true;
    setCarregando(true);
    setFalhou(false);
    try {
      const r = await maisDias(obraId, proxima);
      if (r.ok) {
        setDias((atuais) => [...atuais, ...r.dias]);
        setProxima(r.proximaAntesDe);
      } else {
        setFalhou(true);
      }
    } catch {
      setFalhou(true);
    } finally {
      ocupado.current = false;
      setCarregando(false);
    }
  }

  // Carrega ao rolar. Depois de uma falha, espera o toque em "Tentar de novo".
  const carregarAoVer = useRef(carregar);
  useEffect(() => {
    carregarAoVer.current = carregar;
  });
  useEffect(() => {
    const alvo = fim.current;
    if (!alvo || !proxima || falhou || typeof IntersectionObserver === 'undefined') return;
    const observador = new IntersectionObserver((entradas) => {
      if (entradas.some((e) => e.isIntersecting)) void carregarAoVer.current();
    });
    observador.observe(alvo);
    return () => observador.disconnect();
  }, [proxima, falhou]);

  return (
    <div className="pilha">
      <ol className="linha-tempo" aria-label={T.timeline.label}>
        {dias.map((dia) => {
          const ehHoje = dia.data === hoje;
          return (
            <li key={dia.data} className="linha-tempo__item">
              <span
                className={`linha-tempo__marcador${ehHoje ? ' linha-tempo__marcador--hoje' : ''}`}
                aria-hidden="true"
              />
              <Link className="linha-tempo__dia" href={`/obras/${obraId}/diario/${dia.data}`}>
                <span className="linha-tempo__topo">
                  <span className="linha-tempo__data">{rotuloCurtoDoDia(dia.data)}</span>
                  {ehHoje && <span className="etiqueta etiqueta--hoje">{T.timeline.today}</span>}
                </span>
                <span className="linha-tempo__fatos">
                  <span>
                    <IconeDoClima clima={dia.clima} />
                    {rotuloDoClima(dia.clima)}
                  </span>
                  <span>
                    <IconeEquipe />
                    {textoDaEquipe(dia.equipe)}
                  </span>
                </span>
                <span className="linha-tempo__texto">{dia.servicos}</span>
              </Link>
            </li>
          );
        })}
      </ol>

      <div ref={fim}>
        {falhou && (
          <div className="aviso aviso--erro" role="alert">
            <IconeErro />
            <div>
              <p className="aviso__titulo">{T.timeline.loadMoreError}</p>
              <p>{T.loadError.hint}</p>
            </div>
          </div>
        )}
        {proxima && (
          <button
            type="button"
            className="botao botao--secundario"
            onClick={() => void carregar()}
            disabled={carregando}
            aria-busy={carregando || undefined}
          >
            {carregando ? T.timeline.loading : falhou ? T.retry : T.timeline.showEarlier}
          </button>
        )}
      </div>
    </div>
  );
}
