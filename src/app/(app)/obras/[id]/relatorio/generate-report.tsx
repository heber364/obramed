'use client';

import { useState } from 'react';
import { IconeErro, IconeOk } from '@/app/icons';
import type { EscolhaDePeriodo } from '@/domain/rules/report';
import { report as T } from '@/i18n/pt-BR/report';
import { ResumoDoPeriodo, type PlanoDoResumo } from './period-summary';
import { textoDoPdf } from './summary-format';

// Escolha do período e o PDF pronto para compartilhar ou baixar (issue #12).
// O PDF vem da rota ./pdf; aqui o navegador só recebe o arquivo.

export interface OpcaoDePeriodo {
  valor: EscolhaDePeriodo;
  rotulo: string;
  detalhe?: string;
  /** Pedaço do aviso: "PDF de dezembro pronto". */
  noAviso: string;
}

type Estado =
  | { tipo: 'parado' }
  | { tipo: 'gerando' }
  | { tipo: 'erro'; mensagem: string }
  | { tipo: 'pronto'; arquivo: File; paginas: number; noAviso: string };

function nomeDoArquivo(resposta: Response): string {
  const cabecalho = resposta.headers.get('Content-Disposition') ?? '';
  return /filename="([^"]+)"/.exec(cabecalho)?.[1] ?? 'obramed-relatorio.pdf';
}

function baixar(arquivo: File): void {
  const url = URL.createObjectURL(arquivo);
  const link = document.createElement('a');
  link.href = url;
  link.download = arquivo.name;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function GerarRelatorio({
  obraId,
  opcoes,
  hoje,
  plano,
}: {
  obraId: string;
  opcoes: OpcaoDePeriodo[];
  hoje: string;
  /** Issue 105: a aba Por etapa e o texto do PDF dependem do plano. */
  plano: PlanoDoResumo;
}) {
  const [escolha, setEscolha] = useState<EscolhaDePeriodo>('mes');
  const [de, setDe] = useState('');
  const [ate, setAte] = useState(hoje);
  const [erroDasDatas, setErroDasDatas] = useState<string>();
  const [estado, setEstado] = useState<Estado>({ tipo: 'parado' });
  const gerando = estado.tipo === 'gerando';
  const noAvisoDaEscolha = opcoes.find((o) => o.valor === escolha)?.noAviso ?? T.options.thePeriod;
  // O resumo só carrega com as duas datas certas; enquanto isso, fica escondido.
  const buscaDoResumo =
    escolha !== 'datas'
      ? new URLSearchParams({ periodo: escolha }).toString()
      : de && ate && de <= ate
        ? new URLSearchParams({ periodo: escolha, de, ate }).toString()
        : null;

  function escolher(valor: EscolhaDePeriodo) {
    setEscolha(valor);
    setErroDasDatas(undefined);
    setEstado({ tipo: 'parado' });
  }

  async function gerar() {
    const busca = new URLSearchParams({ periodo: escolha });
    if (escolha === 'datas') {
      if (!de || !ate) return setErroDasDatas(T.errors.pickBothDates);
      if (de > ate) return setErroDasDatas(T.errors.endBeforeStart);
      busca.set('de', de);
      busca.set('ate', ate);
    }
    setErroDasDatas(undefined);
    setEstado({ tipo: 'gerando' });
    try {
      const resposta = await fetch(`/obras/${obraId}/relatorio/pdf?${busca}`, { cache: 'no-store' });
      if (!resposta.ok || resposta.headers.get('Content-Type') !== 'application/pdf') {
        return setEstado({ tipo: 'erro', mensagem: T.errors.network });
      }
      const arquivo = new File([await resposta.blob()], nomeDoArquivo(resposta), { type: 'application/pdf' });
      const paginas = Number(resposta.headers.get('X-Paginas')) || 1;
      const noAviso = opcoes.find((o) => o.valor === escolha)?.noAviso ?? T.options.thePeriod;
      setEstado({ tipo: 'pronto', arquivo, paginas, noAviso });
    } catch {
      setEstado({ tipo: 'erro', mensagem: T.errors.network });
    }
  }

  async function compartilhar(arquivo: File) {
    const dados = { files: [arquivo], title: T.shareTitle };
    if (typeof navigator.canShare === 'function' && navigator.canShare(dados)) {
      try {
        await navigator.share(dados);
      } catch (e) {
        // Fechar a folha de compartilhar não é erro.
        if (e instanceof DOMException && e.name === 'AbortError') return;
        baixar(arquivo);
      }
      return;
    }
    baixar(arquivo);
  }

  return (
    <div className="pilha">
      {estado.tipo === 'erro' && (
        <div className="aviso aviso--erro" role="alert">
          <IconeErro />
          <p>{estado.mensagem}</p>
        </div>
      )}

      <fieldset className="pilha" disabled={gerando}>
        <legend className="campo__rotulo">{T.period}</legend>
        <div className="pilha pilha--estreita" role="group" aria-label={T.periodGroup}>
          {opcoes.map((o) => (
            <button
              key={o.valor}
              type="button"
              className="escolha"
              aria-pressed={escolha === o.valor}
              onClick={() => escolher(o.valor)}
            >
              {o.rotulo}
              {o.detalhe && <span className="escolha__detalhe"> ({o.detalhe})</span>}
            </button>
          ))}
        </div>

        {escolha === 'datas' && (
          <div className="datas-do-relatorio">
            <label className="campo">
              <span className="campo__rotulo">{T.from}</span>
              <input
                className="campo__entrada"
                type="date"
                value={de}
                max={hoje}
                onChange={(e) => setDe(e.target.value)}
                aria-invalid={erroDasDatas !== undefined}
                aria-describedby={erroDasDatas ? 'erro-das-datas' : undefined}
              />
            </label>
            <label className="campo">
              <span className="campo__rotulo">{T.to}</span>
              <input
                className="campo__entrada"
                type="date"
                value={ate}
                onChange={(e) => setAte(e.target.value)}
                aria-invalid={erroDasDatas !== undefined}
                aria-describedby={erroDasDatas ? 'erro-das-datas' : undefined}
              />
            </label>
            {erroDasDatas && (
              <p id="erro-das-datas" className="campo__erro" role="alert">
                {erroDasDatas}
              </p>
            )}
          </div>
        )}
      </fieldset>

      <ResumoDoPeriodo
        obraId={obraId}
        busca={buscaDoResumo}
        titulo={T.spendingTitle(noAvisoDaEscolha)}
        plano={plano}
      />

      <p className="campo__ajuda">{textoDoPdf(plano.pro)}</p>

      {estado.tipo === 'pronto' ? (
        <>
          <div className="aviso aviso--sucesso" role="status">
            <IconeOk />
            <p>{T.pdfReady(estado.noAviso, estado.paginas)}</p>
          </div>
          <button type="button" className="botao" onClick={() => compartilhar(estado.arquivo)}>
            {T.share}
          </button>
          <button type="button" className="botao botao--secundario" onClick={() => baixar(estado.arquivo)}>
            {T.download}
          </button>
        </>
      ) : (
        <button type="button" className="botao" onClick={gerar} aria-busy={gerando} disabled={gerando}>
          {gerando ? T.generating : estado.tipo === 'erro' ? T.retry : T.generate}
        </button>
      )}
    </div>
  );
}
