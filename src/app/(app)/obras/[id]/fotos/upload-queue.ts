import { photos as T } from '@/i18n/pt-BR/photos';
import { ENVIOS_AO_MESMO_TEMPO, MOTIVOS_DA_RECUSA } from './photo-helpers';

// Fila de envio das fotos (#13), sem React: a tela assina e redesenha a cada
// mudança (useSyncExternalStore). Até 3 envios ao mesmo tempo; uma falha não
// para as outras; "Tentar" põe de volta na fila só as que falharam.

export type EstadoDoItem = 'fila' | 'preparando' | 'enviando' | 'falhou';

export interface ItemDaFila {
  uid: number;
  nome: string;
  /** URL local (blob:) da foto escolhida, para mostrar na grade na hora. */
  previa: string;
  estado: EstadoDoItem;
  /** 0 a 100 enquanto envia. */
  progresso: number;
  /** Por que não enviou, quando estado é falhou. */
  erro: string | undefined;
}

export interface Recusa {
  nome: string;
  motivo: string;
}

export interface RetratoDaFila {
  itens: readonly ItemDaFila[];
  recusadas: readonly Recusa[];
  /** Fotos desta leva (desde que a fila ficou vazia) e quantas já subiram. */
  total: number;
  feitas: number;
}

/** O servidor recusou a foto pelo conteúdo: vai para a lista de recusadas. */
export class FotoRecusada extends Error {}

export interface Preparada {
  foto: Blob;
  miniatura: Blob;
}

export interface DependenciasDaFila<P = Preparada> {
  preparar(arquivo: Blob): Promise<P>;
  subir(preparada: P, aoProgredir: (percentual: number) => void): Promise<void>;
  aoEnviar(): void;
  soltarPrevia(url: string): void;
}

interface Interno<P> {
  visivel: ItemDaFila;
  arquivo: Blob;
  /** Já reduzida: "Tentar" não reduz de novo. */
  preparada: P | undefined;
}

export interface FilaDeEnvio {
  adicionar(arquivos: { nome: string; arquivo: Blob; previa: string }[], recusadas?: Recusa[]): void;
  tentarDeNovo(): void;
  esquecerRecusadas(): void;
  retrato(): RetratoDaFila;
  assinar(aoMudar: () => void): () => void;
}

export function criarFilaDeEnvio<P = Preparada>(deps: DependenciasDaFila<P>): FilaDeEnvio {
  let itens: Interno<P>[] = [];
  let recusadas: Recusa[] = [];
  let total = 0;
  let feitas = 0;
  let ativos = 0;
  let proximoUid = 1;
  let retratoAtual: RetratoDaFila = { itens: [], recusadas: [], total: 0, feitas: 0 };
  const ouvintes = new Set<() => void>();

  function publicar() {
    if (itens.length === 0) {
      total = 0;
      feitas = 0;
    }
    retratoAtual = {
      itens: itens.map((i) => i.visivel),
      recusadas: [...recusadas],
      total,
      feitas,
    };
    for (const ouvir of ouvintes) ouvir();
  }

  function mudar(uid: number, mudanca: Partial<ItemDaFila>, preparada?: P) {
    itens = itens.map((i) =>
      i.visivel.uid === uid
        ? { ...i, visivel: { ...i.visivel, ...mudanca }, preparada: preparada ?? i.preparada }
        : i,
    );
    publicar();
  }

  function tirar(uid: number) {
    const item = itens.find((i) => i.visivel.uid === uid);
    if (item) deps.soltarPrevia(item.visivel.previa);
    itens = itens.filter((i) => i.visivel.uid !== uid);
  }

  async function enviar(item: Interno<P>) {
    const { uid, nome } = item.visivel;
    ativos += 1;
    try {
      let preparada = item.preparada;
      if (preparada === undefined) {
        mudar(uid, { estado: 'preparando', progresso: 0 });
        try {
          preparada = await deps.preparar(item.arquivo);
        } catch {
          // O navegador não abriu: não é uma foto que dê para usar.
          recusadas = [...recusadas, { nome: nome, motivo: MOTIVOS_DA_RECUSA.tipo }];
          total -= 1;
          tirar(uid);
          publicar();
          return;
        }
      }
      mudar(uid, { estado: 'enviando', progresso: 0 }, preparada);
      try {
        await deps.subir(preparada, (p) => mudar(uid, { progresso: p }));
      } catch (erro) {
        if (erro instanceof FotoRecusada) {
          recusadas = [...recusadas, { nome: nome, motivo: erro.message }];
          total -= 1;
          tirar(uid);
          publicar();
        } else {
          mudar(uid, {
            estado: 'falhou',
            erro: erro instanceof Error && erro.message ? erro.message : T.uploadErrors.offline,
          });
        }
        return;
      }
      feitas += 1;
      tirar(uid);
      publicar();
      deps.aoEnviar();
    } finally {
      ativos -= 1;
      bombear();
    }
  }

  function bombear() {
    for (const item of itens) {
      if (ativos >= ENVIOS_AO_MESMO_TEMPO) return;
      if (item.visivel.estado === 'fila') void enviar(item);
    }
  }

  return {
    adicionar(arquivos, novasRecusadas = []) {
      for (const a of arquivos) {
        const visivel: ItemDaFila = {
          uid: proximoUid++,
          nome: a.nome,
          previa: a.previa,
          estado: 'fila',
          progresso: 0,
          erro: undefined,
        };
        itens = [...itens, { visivel, arquivo: a.arquivo, preparada: undefined }];
        total += 1;
      }
      recusadas = [...recusadas, ...novasRecusadas];
      publicar();
      bombear();
    },
    tentarDeNovo() {
      itens = itens.map((i) =>
        i.visivel.estado === 'falhou'
          ? { ...i, visivel: { ...i.visivel, estado: 'fila', progresso: 0, erro: undefined } }
          : i,
      );
      publicar();
      bombear();
    },
    esquecerRecusadas() {
      recusadas = [];
      publicar();
    },
    retrato: () => retratoAtual,
    assinar(aoMudar) {
      ouvintes.add(aoMudar);
      return () => ouvintes.delete(aoMudar);
    },
  };
}
