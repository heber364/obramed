'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { IconeCamera, IconeErro, IconeGaleria } from '@/app/icons';
import { dailyLog as T } from '@/i18n/pt-BR/daily-log';
import { criarFilaDeEnvio, type RetratoDaFila } from '../fotos/upload-queue';
import { reduzirFoto } from '../fotos/shrink';
import { subirPara } from '../fotos/upload';
import {
  DIA_CHEIO,
  TIPOS_ACEITOS,
  contagemDoDia,
  faixaDoItem,
  motivoDaRecusa,
  rotuloDaFoto,
  textoDasFalhas,
  textoDasRecusas,
  vagasNoDia,
  type FotoDaTela,
} from '../fotos/photo-helpers';
import { VisorDeFotos, type ControleDoVisor } from '../fotos/photo-viewer';

const SEM_FILA: RetratoDaFila = { itens: [], recusadas: [], total: 0, feitas: 0 };

/** Guarda a data escolhida para o envio ler na hora em que a foto sobe. */
function criarDiaDoEnvio(inicial: string) {
  let atual = inicial;
  return {
    ler: () => atual,
    trocar: (data: string) => {
      atual = data;
    },
  };
}

/** Junta as fotos do servidor e as que subiram agora, sem repetir e sem as apagadas. */
export function fotosNaTela(
  doServidor: readonly FotoDaTela[],
  enviadas: readonly FotoDaTela[],
  apagadas: ReadonlySet<string>,
): FotoDaTela[] {
  const vistas = new Set<string>();
  const lista: FotoDaTela[] = [];
  for (const foto of [...doServidor, ...enviadas]) {
    if (vistas.has(foto.id) || apagadas.has(foto.id)) continue;
    vistas.add(foto.id);
    lista.push(foto);
  }
  return lista;
}

/**
 * Server photos the form shows for the chosen date (issue 145).
 * - Editing a day: the photos follow the record, so they stay when its date changes.
 * - New day: the photos belong to the date they were loaded for. Another date
 *   shows that date's own photos (or none until they arrive), never today's.
 */
export function serverPhotosForDate({
  followsTheDay,
  loaded,
  fetched,
  date,
}: {
  followsTheDay: boolean;
  loaded: readonly FotoDaTela[];
  fetched: { date: string; photos: readonly FotoDaTela[] };
  date: string;
}): FotoDaTela[] {
  if (followsTheDay) return [...loaded];
  return fetched.date === date ? [...fetched.photos] : [];
}

/**
 * "Fotos do dia" no formulário do diário (#72). Cada foto sobe na hora,
 * ligada à data escolhida no formulário; ao salvar, as fotos mostradas aqui
 * vão com o dia (também se a data mudou). Até 10 por dia.
 */
export function FotosDoDia({
  obraId,
  data,
  fotos,
  aoMudarEnvio,
}: {
  obraId: string;
  /** Data escolhida no formulário agora (AAAA-MM-DD). */
  data: string;
  /** Fotos que o dia já tinha ao abrir o formulário. */
  fotos: FotoDaTela[];
  /** Avisa o formulário se ainda há foto subindo, para segurar o Salvar. */
  aoMudarEnvio: (subindo: boolean) => void;
}) {
  const [diaDoEnvio] = useState(() => criarDiaDoEnvio(data));
  useEffect(() => diaDoEnvio.trocar(data), [diaDoEnvio, data]);

  const [enviadas, setEnviadas] = useState<FotoDaTela[]>([]);
  const [apagadas, setApagadas] = useState<ReadonlySet<string>>(() => new Set());
  const [fila] = useState(() =>
    criarFilaDeEnvio({
      preparar: reduzirFoto,
      subir: subirPara(obraId, {
        dia: diaDoEnvio.ler,
        aoSubir: (id, dia) =>
          setEnviadas((atuais) => [
            ...atuais,
            { id, criadoEm: new Date().toISOString(), criadoPorNome: null, dataDoDiario: dia ?? data },
          ]),
      }),
      aoEnviar: () => {},
      soltarPrevia: (url) => URL.revokeObjectURL(url),
    }),
  );
  const envio = useSyncExternalStore(fila.assinar, fila.retrato, () => SEM_FILA);

  const camera = useRef<HTMLInputElement>(null);
  const galeria = useRef<HTMLInputElement>(null);
  const visor = useRef<ControleDoVisor>(null);
  const miniaturas = useRef(new Map<string, HTMLButtonElement>());

  const subindo = envio.itens.some((i) => i.estado !== 'falhou');
  useEffect(() => {
    aoMudarEnvio(subindo);
  }, [subindo, aoMudarEnvio]);

  // Sair da página no meio do envio perde as fotos que faltam: o navegador avisa.
  const naFila = envio.itens.length > 0;
  useEffect(() => {
    if (!naFila) return;
    const avisar = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', avisar);
    return () => window.removeEventListener('beforeunload', avisar);
  }, [naFila]);

  const lista = fotosNaTela(fotos, enviadas, apagadas);
  const vagas = vagasNoDia(lista.length, envio.itens.length);
  const falhas = envio.itens.filter((i) => i.estado === 'falhou');
  const recusa = textoDasRecusas(envio.recusadas.length, envio.total);

  function escolher(arquivos: FileList | null) {
    if (!arquivos || arquivos.length === 0) return;
    const aceitos: { nome: string; arquivo: Blob; previa: string }[] = [];
    const recusados: { nome: string; motivo: string }[] = [];
    for (const arquivo of Array.from(arquivos)) {
      const motivo = motivoDaRecusa(arquivo) ?? (aceitos.length >= vagas ? DIA_CHEIO : undefined);
      if (motivo) recusados.push({ nome: arquivo.name, motivo });
      else aceitos.push({ nome: arquivo.name, arquivo, previa: URL.createObjectURL(arquivo) });
    }
    fila.adicionar(aceitos, recusados);
  }

  return (
    <div className="campo">
      <div className="campo__topo">
        <p className="campo__rotulo" id="dia-fotos-rotulo">
          {T.photos.label}
        </p>
        <span className="campo__ajuda">{contagemDoDia(lista.length + envio.itens.length)}</span>
      </div>

      {lista.map((foto) => (
        <input key={foto.id} type="hidden" name="foto" value={foto.id} />
      ))}

      {falhas.length > 0 && (
        <div className="aviso aviso--erro" role="alert">
          <IconeErro />
          <div className="pilha pilha--estreita">
            <p>
              {textoDasFalhas(falhas.length)} {falhas[0]?.erro}
            </p>
            <button type="button" className="botao botao--secundario" onClick={() => fila.tentarDeNovo()}>
              {T.photos.retry}
            </button>
          </div>
        </div>
      )}

      {envio.recusadas.length > 0 && (
        <div className="aviso aviso--erro" role="alert">
          <IconeErro />
          <div className="pilha pilha--estreita">
            <p className="aviso__titulo">{recusa.titulo}</p>
            {envio.itens.length > 0 && <p>{recusa.detalhe}</p>}
            <ul className="recusas">
              {envio.recusadas.map((r, i) => (
                <li key={i}>
                  <strong>{r.nome}</strong>: {r.motivo}
                </li>
              ))}
            </ul>
            <button
              type="button"
              className="botao botao--secundario"
              onClick={() => fila.esquecerRecusadas()}
            >
              {T.photos.understood}
            </button>
          </div>
        </div>
      )}

      <ul className="fotos-grade" aria-labelledby="dia-fotos-rotulo">
        {lista.map((foto, i) => (
          <li key={foto.id}>
            <button
              ref={(el) => {
                if (el) miniaturas.current.set(foto.id, el);
                else miniaturas.current.delete(foto.id);
              }}
              type="button"
              className="foto-miniatura"
              aria-label={rotuloDaFoto(i + 1, foto)}
              onClick={() => visor.current?.abrir(i)}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- rota da app com sessão, sem otimização */}
              <img src={`/fotos/${foto.id}/miniatura`} alt="" loading="lazy" decoding="async" />
            </button>
          </li>
        ))}
        {envio.itens.map((item) => (
          <li key={`envio-${item.uid}`}>
            <span className={`foto-miniatura${item.estado === 'falhou' ? ' foto-miniatura--falhou' : ''}`}>
              {/* eslint-disable-next-line @next/next/no-img-element -- prévia local (blob:), sem otimização */}
              <img src={item.previa} alt={T.photos.chosen(item.nome)} />
              <span className="foto-miniatura__estado">
                {item.estado === 'falhou' && <IconeErro />}
                {faixaDoItem(item)}
                {item.estado === 'enviando' && (
                  <span className="progresso progresso--fina" aria-hidden="true">
                    <span className="progresso__barra" style={{ width: `${item.progresso}%` }} />
                  </span>
                )}
              </span>
            </span>
          </li>
        ))}
        {vagas > 0 && (
          <>
            <li>
              <button type="button" className="foto-acrescentar" onClick={() => camera.current?.click()}>
                <IconeCamera />
                {T.photos.takePhoto}
              </button>
            </li>
            <li>
              <button
                type="button"
                className="foto-acrescentar foto-acrescentar--suave"
                onClick={() => galeria.current?.click()}
              >
                <IconeGaleria />
                {T.photos.gallery}
              </button>
            </li>
          </>
        )}
      </ul>

      <p className="campo__ajuda">{vagas > 0 ? T.photos.tapToView : T.photos.dayFull(DIA_CHEIO)}</p>

      <input
        ref={camera}
        className="so-leitor"
        type="file"
        accept={TIPOS_ACEITOS}
        capture="environment"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          escolher(e.currentTarget.files);
          e.currentTarget.value = '';
        }}
      />
      <input
        ref={galeria}
        className="so-leitor"
        type="file"
        accept={TIPOS_ACEITOS}
        multiple
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          escolher(e.currentTarget.files);
          e.currentTarget.value = '';
        }}
      />

      <VisorDeFotos
        ref={visor}
        obraId={obraId}
        fotos={lista}
        aoFechar={(foto) => foto && miniaturas.current.get(foto.id)?.focus()}
        aoApagar={(foto) => setApagadas((atuais) => new Set([...atuais, foto.id]))}
      />
    </div>
  );
}
