'use client';

import Link from 'next/link';
import { unstable_rethrow } from 'next/navigation';
import { useActionState, useEffect, useRef, useState } from 'react';
import { IconeApagar, IconeCalendario, IconeErro, IconeFechar, IconeVoltar } from '@/app/icones';
import type { Categoria, TipoDeLancamento } from '@/dominio/entidades';
import { formatarData } from '@/lib/datas';
import { formatarReais } from '@/lib/dinheiro';
import { alterarLancamento, lancar, type EstadoDoLancamento } from '../../dinheiro/acoes';
import { IconeDaCategoria } from '../../icone-da-categoria';
import { aplicarTecla, ehTecla, type Tecla } from '../teclado';

interface Estado extends EstadoDoLancamento {
  /** Não chegou ao servidor ou o servidor falhou. O valor digitado continua. */
  falha?: boolean;
  tentativa: number;
}

const TECLAS: { tecla: Tecla; rotulo?: string }[] = [
  { tecla: '1' },
  { tecla: '2' },
  { tecla: '3' },
  { tecla: '4' },
  { tecla: '5' },
  { tecla: '6' },
  { tecla: '7' },
  { tecla: '8' },
  { tecla: '9' },
  { tecla: '00', rotulo: 'Dois zeros' },
  { tecla: '0' },
  { tecla: 'apagar', rotulo: 'Apagar último número' },
];

/** "Hoje, 16/12" ou "10/12/2026". */
function rotuloDaData(data: string, hoje: string): string {
  return data === hoje ? `Hoje, ${data.slice(8, 10)}/${data.slice(5, 7)}` : formatarData(data);
}

/** Lançamento que está sendo editado. Sem isto, a tela lança um novo. */
export interface Edicao {
  id: string;
  valorCentavos: number;
  data: string;
  descricao: string | null;
}

export function FormularioDeValor({
  obraId,
  tipo,
  categoria,
  rotuloDaCategoria,
  hoje,
  edicao,
}: {
  obraId: string;
  tipo: TipoDeLancamento;
  categoria: Categoria;
  rotuloDaCategoria: string;
  hoje: string;
  edicao?: Edicao;
}) {
  const [centavos, setCentavos] = useState(edicao?.valorCentavos ?? 0);
  const [data, setData] = useState(edicao?.data ?? hoje);
  const formRef = useRef<HTMLFormElement>(null);
  const dataRef = useRef<HTMLInputElement>(null);

  const [estado, enviar, enviando] = useActionState(
    async (anterior: Estado, form: FormData): Promise<Estado> => {
      const tentativa = anterior.tentativa + 1;
      try {
        const acao = edicao ? alterarLancamento : lancar;
        return { ...(await acao({}, form)), tentativa };
      } catch (erro) {
        // O redirect depois de salvar chega como exceção do Next: deixa passar.
        unstable_rethrow(erro);
        return { falha: true, tentativa };
      }
    },
    { tentativa: 0 },
  );

  // Na edição, "trocar" leva à escolha de categoria, que volta para esta tela;
  // voltar e fechar levam ao detalhe, sem salvar.
  const detalhe = edicao && `/obras/${obraId}/dinheiro/${edicao.id}`;
  const trocarCategoria = edicao
    ? `/obras/${obraId}/lancar?editar=${edicao.id}&tipo=${tipo}`
    : `/obras/${obraId}/lancar${tipo === 'receita' ? '?tipo=receita' : ''}`;
  const voltarPara = detalhe ?? trocarCategoria;
  const fecharPara = detalhe ?? `/obras/${obraId}/dinheiro`;
  const zerado = centavos === 0;
  const sinal = tipo === 'receita' ? '+' : '−';
  const nomeDoTipo = tipo === 'receita' ? 'receita' : 'despesa';

  // Teclado físico: números, Backspace e Enter. Fora do campo de descrição.
  useEffect(() => {
    function aoTeclar(evento: KeyboardEvent) {
      const alvo = evento.target as HTMLElement | null;
      if (alvo?.closest('input, textarea, select') || evento.ctrlKey || evento.metaKey || evento.altKey)
        return;
      if (enviando) return;
      if (evento.key === 'Backspace') {
        evento.preventDefault();
        setCentavos((c) => aplicarTecla(c, 'apagar'));
      } else if (ehTecla(evento.key) && evento.key !== 'apagar') {
        const tecla = evento.key;
        setCentavos((c) => aplicarTecla(c, tecla));
      } else if (evento.key === 'Enter' && !zerado) {
        evento.preventDefault();
        formRef.current?.requestSubmit();
      }
    }
    window.addEventListener('keydown', aoTeclar);
    return () => window.removeEventListener('keydown', aoTeclar);
  }, [enviando, zerado]);

  function abrirData() {
    const campo = dataRef.current;
    if (!campo) return;
    try {
      campo.showPicker();
    } catch {
      campo.focus();
    }
  }

  const erro = estado.falha ? 'Não deu para salvar. Confira a internet e tente de novo.' : estado.erro;

  return (
    <main>
      <header className="cabecalho-tela cabecalho-tela--com-acao">
        <Link
          className="botao-icone"
          href={voltarPara}
          aria-label={edicao ? 'Voltar sem salvar' : 'Voltar para a categoria'}
        >
          <IconeVoltar />
        </Link>
        <div className="cabecalho-tela__texto">
          <h1>{edicao ? `Editar ${nomeDoTipo}` : tipo === 'receita' ? 'Receita' : 'Despesa'}</h1>
        </div>
        <Link className="botao-icone" href={fecharPara} aria-label="Fechar sem salvar">
          <IconeFechar />
        </Link>
      </header>

      <form ref={formRef} action={enviar} noValidate aria-busy={enviando || undefined} className="pilha">
        {erro && (
          <div className="aviso aviso--erro" role="alert">
            <IconeErro />
            <p>{erro}</p>
          </div>
        )}

        {edicao ? (
          <input type="hidden" name="id" value={edicao.id} />
        ) : (
          <input type="hidden" name="obraId" value={obraId} />
        )}
        <input type="hidden" name="tipo" value={tipo} />
        <input type="hidden" name="categoria" value={categoria} />
        <input type="hidden" name="valorCentavos" value={String(centavos)} />

        <p className="chip-escolhido">
          <IconeDaCategoria categoria={categoria} />
          <span>{rotuloDaCategoria}</span>
          <Link href={trocarCategoria} aria-label={`Trocar a categoria ${rotuloDaCategoria}`}>
            trocar
          </Link>
        </p>

        <div className="pilha pilha--estreita">
          <output
            className={`valor-saida${tipo === 'receita' ? ' valor-saida--entrada' : ''}`}
            aria-live="polite"
          >
            <span aria-hidden="true">{sinal}</span>
            <span className="so-leitor">{nomeDoTipo} de </span>
            <span className="card__cifrao">R$</span>
            {formatarReais(centavos)}
          </output>
          <p className="campo__ajuda">
            {zerado
              ? 'Toque nos números. As duas últimas casas são os centavos.'
              : 'As duas últimas casas são os centavos.'}
          </p>
        </div>

        <fieldset className="pilha" disabled={enviando}>
          <legend className="so-leitor">Opcionais</legend>
          <div className="opcionais">
            <button type="button" className="botao botao--secundario" onClick={abrirData}>
              <IconeCalendario />
              <span>
                <span className="so-leitor">Data: </span>
                {rotuloDaData(data, hoje)}
              </span>
            </button>
            <input
              ref={dataRef}
              className="so-leitor"
              type="date"
              name="data"
              value={data}
              max="9999-12-31"
              tabIndex={-1}
              aria-hidden="true"
              onChange={(e) => setData(e.currentTarget.value || hoje)}
            />
          </div>
          <div className="campo">
            <label className="campo__rotulo" htmlFor="lancamento-descricao">
              Descrição (opcional)
            </label>
            <input
              id="lancamento-descricao"
              name="descricao"
              className="campo__entrada"
              maxLength={120}
              defaultValue={edicao?.descricao ?? ''}
              autoComplete="off"
              enterKeyHint="done"
            />
          </div>

          <div className="teclado-valor" role="group" aria-label="Teclado do valor">
            {TECLAS.map(({ tecla, rotulo }) => (
              <button
                key={tecla}
                type="button"
                className="teclado-valor__tecla"
                aria-label={rotulo}
                onClick={() => setCentavos((c) => aplicarTecla(c, tecla))}
              >
                {tecla === 'apagar' ? <IconeApagar /> : tecla}
              </button>
            ))}
          </div>
        </fieldset>

        <div className="barra-acoes">
          <button
            type="submit"
            className="botao"
            disabled={zerado || enviando}
            aria-busy={enviando || undefined}
          >
            {enviando
              ? 'Salvando…'
              : zerado
                ? 'Digite o valor'
                : estado.falha
                  ? 'Tentar de novo'
                  : edicao
                    ? 'Salvar alteração'
                    : `Salvar ${nomeDoTipo}`}
          </button>
        </div>
      </form>
    </main>
  );
}
