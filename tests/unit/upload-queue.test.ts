import { describe, expect, it, vi } from 'vitest';
import { FotoRecusada, criarFilaDeEnvio } from '@/app/(app)/obras/[id]/fotos/upload-queue';
import { MOTIVOS_DA_RECUSA } from '@/app/(app)/obras/[id]/fotos/photo-helpers';

/** Promessa que o teste resolve quando quiser. */
function adiada() {
  let resolver!: () => void;
  let rejeitar!: (e: unknown) => void;
  const promessa = new Promise<void>((ok, falha) => {
    resolver = ok;
    rejeitar = falha;
  });
  return { promessa, resolver, rejeitar };
}

const esperar = () => new Promise((r) => setTimeout(r, 0));
const arquivo = (nome: string) => ({ nome, arquivo: new Blob([nome]), previa: `blob:${nome}` });

function montar() {
  const envios: { nome: string; adiada: ReturnType<typeof adiada>; progresso: (p: number) => void }[] = [];
  const preparar = vi.fn(async (b: Blob) => ({ nome: await b.text() }));
  const aoEnviar = vi.fn();
  const soltarPrevia = vi.fn();
  const fila = criarFilaDeEnvio<{ nome: string }>({
    preparar,
    subir: (p, progresso) => {
      const a = adiada();
      envios.push({ nome: p.nome, adiada: a, progresso });
      return a.promessa;
    },
    aoEnviar,
    soltarPrevia,
  });
  return { fila, envios, preparar, aoEnviar, soltarPrevia };
}

describe('fila de envio das fotos', () => {
  it('envia até 3 ao mesmo tempo e o resto espera', async () => {
    const { fila, envios } = montar();
    fila.adicionar(['a', 'b', 'c', 'd', 'e'].map(arquivo));
    await esperar();
    expect(envios.map((e) => e.nome)).toEqual(['a', 'b', 'c']);
    expect(fila.retrato().itens.map((i) => i.estado)).toEqual([
      'enviando',
      'enviando',
      'enviando',
      'fila',
      'fila',
    ]);
    envios[0]?.adiada.resolver();
    await esperar();
    await esperar();
    expect(envios.map((e) => e.nome)).toEqual(['a', 'b', 'c', 'd']);
    expect(fila.retrato()).toMatchObject({ total: 5, feitas: 1 });
  });

  it('mostra o progresso e tira a foto enviada, soltando a prévia', async () => {
    const { fila, envios, aoEnviar, soltarPrevia } = montar();
    fila.adicionar([arquivo('a')]);
    await esperar();
    envios[0]?.progresso(64);
    expect(fila.retrato().itens[0]).toMatchObject({ estado: 'enviando', progresso: 64 });
    envios[0]?.adiada.resolver();
    await esperar();
    expect(fila.retrato().itens).toEqual([]);
    expect(fila.retrato()).toMatchObject({ total: 0, feitas: 0 });
    expect(aoEnviar).toHaveBeenCalledTimes(1);
    expect(soltarPrevia).toHaveBeenCalledWith('blob:a');
  });

  it('uma falha não para as outras, e Tentar reenvia só a que falhou sem reduzir de novo', async () => {
    const { fila, envios, preparar } = montar();
    fila.adicionar([arquivo('a'), arquivo('b')]);
    await esperar();
    envios[0]?.adiada.rejeitar(new Error('Sem internet.'));
    envios[1]?.adiada.resolver();
    await esperar();
    expect(fila.retrato().itens).toEqual([
      expect.objectContaining({ nome: 'a', estado: 'falhou', erro: 'Sem internet.' }),
    ]);
    fila.tentarDeNovo();
    await esperar();
    expect(envios.map((e) => e.nome)).toEqual(['a', 'b', 'a']);
    expect(preparar).toHaveBeenCalledTimes(2);
  });

  it('foto recusada pelo servidor ou que o navegador não abre vai para as recusadas', async () => {
    const { fila, envios, preparar } = montar();
    preparar.mockRejectedValueOnce(new Error('não abriu'));
    fila.adicionar([arquivo('x'), arquivo('y')], [{ nome: 'z.pdf', motivo: MOTIVOS_DA_RECUSA.tipo }]);
    await esperar();
    envios[0]?.adiada.rejeitar(new FotoRecusada('Foto animada não entra. Use uma foto parada.'));
    await esperar();
    expect(fila.retrato().recusadas).toEqual([
      { nome: 'z.pdf', motivo: MOTIVOS_DA_RECUSA.tipo },
      { nome: 'x', motivo: MOTIVOS_DA_RECUSA.tipo },
      { nome: 'y', motivo: 'Foto animada não entra. Use uma foto parada.' },
    ]);
    expect(fila.retrato().itens).toEqual([]);
    fila.esquecerRecusadas();
    expect(fila.retrato().recusadas).toEqual([]);
  });

  it('avisa quem assina a cada mudança e deixa de avisar ao sair', async () => {
    const { fila } = montar();
    const ouvir = vi.fn();
    const sair = fila.assinar(ouvir);
    fila.adicionar([arquivo('a')]);
    expect(ouvir).toHaveBeenCalled();
    sair();
    ouvir.mockClear();
    fila.esquecerRecusadas();
    expect(ouvir).not.toHaveBeenCalled();
  });
});
