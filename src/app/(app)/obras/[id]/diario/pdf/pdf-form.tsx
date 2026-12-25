'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { IconeErro, IconeOk, IconeRelatorio } from '@/app/icons';
import { dailyLog } from '@/i18n/pt-BR/daily-log';
import { monthOf } from '@/lib/dates';
import { detalheDasFotos, resumoDoArquivo } from './pdf-helpers';

const T = dailyLog.pdf.screen;

type Escolha = 'dia' | 'semana' | 'mes' | 'datas';

export interface OpcaoPronta {
  escolha: 'dia' | 'semana' | 'mes';
  /** "Terça, 15/12 · 1 dia registrado". */
  detalhe: string;
  /** Fotos que entram no PDF nesse período. */
  fotos: number;
}

const ROTULOS: Record<OpcaoPronta['escolha'], string> = {
  dia: T.onlyThisDay,
  semana: T.thisWeek,
  mes: T.thisMonth,
};

interface PdfPronto {
  url: string;
  nome: string;
  arquivo: File;
  resumo: string;
}

type Fase =
  | { fase: 'escolhendo' }
  | { fase: 'gerando' }
  | { fase: 'pronto'; pdf: PdfPronto }
  | { fase: 'erro'; mensagem: string };

/** O nome que o servidor deu ao arquivo, no Content-Disposition. */
export function nomeDaResposta(cabecalho: string | null, reserva: string): string {
  const achado = cabecalho?.match(/filename="([^"]+)"/);
  return achado?.[1] ?? reserva;
}

/** O endereço da rota do arquivo para o que a pessoa escolheu. */
export function enderecoDoPdf(
  obraId: string,
  pedido: { escolha: Escolha; dia: string; de: string; ate: string; fotos: boolean; nomes: boolean },
): string {
  const busca = new URLSearchParams({ periodo: pedido.escolha, dia: pedido.dia });
  if (pedido.escolha === 'datas') {
    busca.set('de', pedido.de);
    busca.set('ate', pedido.ate);
  }
  busca.set('fotos', pedido.fotos ? '1' : '0');
  busca.set('nomes', pedido.nomes ? '1' : '0');
  return `/obras/${obraId}/diario/pdf/arquivo?${busca.toString()}`;
}

/** Só o servidor do OBRAMED escreve esses textos (400, 403, 404); o resto vira a mensagem padrão. */
async function mensagemDoErro(resposta: Response): Promise<string> {
  if (![400, 403, 404].includes(resposta.status)) return T.failed;
  const tipo = resposta.headers.get('Content-Type') ?? '';
  if (!tipo.startsWith('text/plain')) return T.failed;
  const texto = (await resposta.text()).trim();
  return texto.length > 0 && texto.length <= 200 ? texto : T.failed;
}

export function FormularioDoPdf({
  obraId,
  dia,
  opcoes,
  fotosPorDia,
}: {
  obraId: string;
  dia: string;
  opcoes: readonly OpcaoPronta[];
  fotosPorDia: number;
}) {
  const [escolha, setEscolha] = useState<Escolha>('mes');
  const [de, setDe] = useState(`${monthOf(dia)}-01`);
  const [ate, setAte] = useState(dia);
  const [fotos, setFotos] = useState(true);
  const [nomes, setNomes] = useState(false);
  const [estado, setEstado] = useState<Fase>({ fase: 'escolhendo' });
  const [podeMandar, setPodeMandar] = useState(false);

  const urlPronta = estado.fase === 'pronto' ? estado.pdf.url : null;
  // O arquivo fica na memória do navegador: some quando a pessoa sai ou gera outro.
  useEffect(() => {
    return () => {
      if (urlPronta) URL.revokeObjectURL(urlPronta);
    };
  }, [urlPronta]);

  const fotosDaEscolha = escolha === 'datas' ? null : (opcoes.find((o) => o.escolha === escolha)?.fotos ?? 0);
  const gerando = estado.fase === 'gerando';

  async function gerar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setEstado({ fase: 'gerando' });
    try {
      const resposta = await fetch(enderecoDoPdf(obraId, { escolha, dia, de, ate, fotos, nomes }), {
        credentials: 'same-origin',
        cache: 'no-store',
      });
      if (!resposta.ok) {
        setEstado({ fase: 'erro', mensagem: await mensagemDoErro(resposta) });
        return;
      }
      const blob = await resposta.blob();
      const nome = nomeDaResposta(resposta.headers.get('Content-Disposition'), 'diario.pdf');
      const arquivo = new File([blob], nome, { type: 'application/pdf' });
      const resumo = resumoDoArquivo(
        Number(resposta.headers.get('X-Dias') ?? 0),
        Number(resposta.headers.get('X-Fotos') ?? 0),
        blob.size,
      );
      setPodeMandar(typeof navigator.canShare === 'function' && navigator.canShare({ files: [arquivo] }));
      setEstado({ fase: 'pronto', pdf: { url: URL.createObjectURL(blob), nome, arquivo, resumo } });
    } catch {
      setEstado({ fase: 'erro', mensagem: T.failed });
    }
  }

  async function mandar(pdf: PdfPronto) {
    try {
      await navigator.share({ files: [pdf.arquivo], title: pdf.nome });
    } catch {
      // A pessoa fechou a folha do celular: nada a fazer.
    }
  }

  if (estado.fase === 'pronto') {
    const { pdf } = estado;
    return (
      <div className="pilha">
        <div className="aviso aviso--sucesso" role="status">
          <IconeOk />
          <div>
            <p>
              <strong>{T.ready}</strong>
            </p>
            <p>{T.readySub}</p>
          </div>
        </div>
        <div className="arquivo-pronto">
          <span className="opcao-de-compartilhar__icone">
            <IconeRelatorio />
          </span>
          <span className="arquivo-pronto__texto">
            <span className="arquivo-pronto__nome">{pdf.nome}</span>
            <span className="campo__ajuda">{pdf.resumo}</span>
          </span>
        </div>
        {podeMandar && (
          <button type="button" className="botao" onClick={() => void mandar(pdf)}>
            {T.sendOnWhatsapp}
          </button>
        )}
        <a className={podeMandar ? 'botao botao--secundario' : 'botao'} href={pdf.url} download={pdf.nome}>
          {T.download}
        </a>
        <button
          type="button"
          className="botao botao--secundario"
          onClick={() => setEstado({ fase: 'escolhendo' })}
        >
          {T.another}
        </button>
      </div>
    );
  }

  return (
    <form className="pilha" onSubmit={gerar} aria-busy={gerando || undefined}>
      <fieldset className="pilha grupo-escolhas" disabled={gerando}>
        <legend>{T.period}</legend>
        {opcoes.map((o) => (
          <label key={o.escolha} className="escolha-radio">
            <input
              type="radio"
              name="periodo"
              value={o.escolha}
              checked={escolha === o.escolha}
              onChange={() => setEscolha(o.escolha)}
            />
            <span className="escolha-radio__texto">
              {ROTULOS[o.escolha]}
              <span className="escolha-radio__detalhe">{o.detalhe}</span>
            </span>
          </label>
        ))}
        <label className="escolha-radio">
          <input
            type="radio"
            name="periodo"
            value="datas"
            checked={escolha === 'datas'}
            onChange={() => setEscolha('datas')}
          />
          <span className="escolha-radio__texto">
            {T.pickDates}
            <span className="escolha-radio__detalhe">{T.fromDayToDay}</span>
          </span>
        </label>
        {escolha === 'datas' && (
          <div className="datas-do-pdf">
            <div className="campo">
              <label className="campo__rotulo" htmlFor="pdf-de">
                {T.from}
              </label>
              <input
                id="pdf-de"
                className="campo__entrada"
                type="date"
                required
                value={de}
                max={ate || undefined}
                onChange={(e) => setDe(e.currentTarget.value)}
              />
            </div>
            <div className="campo">
              <label className="campo__rotulo" htmlFor="pdf-ate">
                {T.to}
              </label>
              <input
                id="pdf-ate"
                className="campo__entrada"
                type="date"
                required
                value={ate}
                min={de || undefined}
                onChange={(e) => setAte(e.currentTarget.value)}
              />
            </div>
          </div>
        )}
      </fieldset>

      <fieldset className="pilha grupo-escolhas" disabled={gerando}>
        <legend>{T.whatsIncluded}</legend>
        <label className="escolha-radio">
          <input
            type="checkbox"
            name="fotos"
            checked={fotos}
            onChange={(e) => setFotos(e.currentTarget.checked)}
          />
          <span className="escolha-radio__texto">
            {T.photos}
            <span className="escolha-radio__detalhe">{detalheDasFotos(fotosPorDia, fotosDaEscolha)}</span>
          </span>
        </label>
        <label className="escolha-radio">
          <input
            type="checkbox"
            name="nomes"
            checked={nomes}
            onChange={(e) => setNomes(e.currentTarget.checked)}
          />
          <span className="escolha-radio__texto">
            {T.crewNames}
            <span className="escolha-radio__detalhe">{T.noNamesExample}</span>
          </span>
        </label>
      </fieldset>

      {estado.fase === 'erro' && (
        <div className="aviso aviso--erro" role="alert">
          <IconeErro />
          <p>{estado.mensagem}</p>
        </div>
      )}

      <button type="submit" className="botao" disabled={gerando} aria-busy={gerando || undefined}>
        {gerando ? T.generating : T.generate}
      </button>
      {gerando && (
        <p className="campo__ajuda" role="status">
          {T.takesAWhile}
        </p>
      )}
    </form>
  );
}
